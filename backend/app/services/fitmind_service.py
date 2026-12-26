import json
from datetime import timedelta
from decimal import Decimal
from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.constants import AIPlanStatus, TrainerClientStatus, WorkoutStatus
from app.models.attendance import AttendanceLog
from app.models.fitmind import (
    AIFitnessPlan,
    AIPlanReview,
    FitnessAssessment,
    FitnessProgressReport,
)
from app.models.profiles import MemberProfile, TrainerClient, TrainerProfile
from app.models.verification import FitnessMeasurement
from app.models.workout import DailyWorkout
from app.schemas.fitmind import (
    MemberPlanResponseRequest,
    OnboardingAssessmentRequest,
    TrainerPlanReviewRequest,
)
from app.services.attendance_service import calculate_streaks, get_gym_timezone
from app.services.notification_service import create_notification
from app.utils.time import gym_today, utc_now


DIET_DISCLAIMER = (
    "Guidance only: FITMIND nutrition plans are general fitness guidance and not medical nutrition therapy. "
    "Consult a qualified dietitian or physician if you have medical conditions."
)


def _calculate_macros(assessment: FitnessAssessment) -> tuple[int, int, int, int]:
    weight = float(assessment.weight_kg or 70)
    height = float(assessment.height_cm or 170)
    age = assessment.age or 26
    gender = (assessment.gender or "Male").lower()

    # Mifflin-St Jeor BMR
    bmr = 10 * weight + 6.25 * height - 5 * age + (5 if gender == "male" else -161)
    activity_mult = {
        "Sedentary": 1.2,
        "Light": 1.375,
        "Moderate": 1.55,
        "Active": 1.725,
    }.get(assessment.daily_activity_level or "Moderate", 1.45)
    tdee = bmr * activity_mult

    goal = assessment.primary_goal
    if goal == "Fat Loss":
        calories = max(1350, int(round(tdee - 450)))
        protein_g = int(round(weight * 1.8))
    elif goal == "Muscle Gain":
        calories = int(round(tdee + 300))
        protein_g = int(round(weight * 1.9))
    elif goal == "Strength":
        calories = int(round(tdee + 200))
        protein_g = int(round(weight * 1.8))
    else:
        calories = int(round(tdee))
        protein_g = int(round(weight * 1.5))

    fats_g = max(45, int(round((calories * 0.25) / 9)))
    carbs_g = max(80, int(round((calories - (protein_g * 4 + fats_g * 9)) / 4)))
    return calories, protein_g, carbs_g, fats_g


def _build_workout_split(assessment: FitnessAssessment) -> list[dict]:
    days = assessment.days_per_week
    level = assessment.experience_level
    goal = assessment.primary_goal
    limitations = (assessment.injuries_or_limitations or "").lower()
    duration = assessment.session_duration_minutes

    sets = 3 if level == "Beginner" else 4
    reps = "8-10" if goal == "Strength" else ("12-15" if goal == "Fat Loss" else "10-12")
    rest = "90s" if goal == "Strength" else "60s"

    knee_safe = any(k in limitations for k in ("knee", "acl", "meniscus"))
    back_safe = any(k in limitations for k in ("back", "spine", "disc", "slip"))

    templates_by_focus = {
        "Chest & Triceps": [
            {"name": "Incline Dumbbell Press", "sets": sets, "reps": reps, "rest": rest},
            {"name": "Flat Bench Press" if not back_safe else "Machine Chest Press", "sets": sets, "reps": reps, "rest": rest},
            {"name": "Cable Triceps Pushdown", "sets": 3, "reps": "12", "rest": "60s"},
        ],
        "Back & Biceps": [
            {"name": "Lat Pulldown", "sets": sets, "reps": reps, "rest": rest},
            {"name": "Chest-Supported Row" if back_safe else "Seated Cable Row", "sets": sets, "reps": reps, "rest": rest},
            {"name": "Dumbbell Bicep Curl", "sets": 3, "reps": "12", "rest": "45s"},
        ],
        "Legs & Core": [
            {"name": "Leg Press (Controlled Range)" if knee_safe else "Goblet / Barbell Squat", "sets": sets, "reps": reps, "rest": "90s"},
            {"name": "Seated Leg Curl", "sets": 3, "reps": "12", "rest": "60s"},
            {"name": "Forearm Plank", "sets": 3, "reps": "45s", "rest": "45s"},
        ],
        "Shoulders & Core": [
            {"name": "Dumbbell Overhead Shoulder Press", "sets": sets, "reps": reps, "rest": "75s"},
            {"name": "Lateral Raises", "sets": 3, "reps": "15", "rest": "45s"},
            {"name": "Dead Bug / Core Stability", "sets": 3, "reps": "12", "rest": "45s"},
        ],
        "Full Body Conditioning": [
            {"name": "Kettlebell / Dumbbell Goblet Squat", "sets": 3, "reps": "12", "rest": "60s"},
            {"name": "Push-Ups or Chest Press", "sets": 3, "reps": "12", "rest": "60s"},
            {"name": "Incline Brisk Walk / Rowing", "sets": 1, "reps": "15 min", "rest": "—"},
        ],
    }

    week_days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    if days <= 3:
        focuses = ["Full Body Conditioning", "Rest", "Full Body Conditioning", "Rest", "Full Body Conditioning", "Active Recovery", "Rest"]
    elif days == 4:
        focuses = ["Chest & Triceps", "Back & Biceps", "Rest", "Legs & Core", "Shoulders & Core", "Active Recovery", "Rest"]
    elif days == 5:
        focuses = ["Chest & Triceps", "Back & Biceps", "Legs & Core", "Shoulders & Core", "Full Body Conditioning", "Active Recovery", "Rest"]
    else:
        focuses = ["Chest & Triceps", "Back & Biceps", "Legs & Core", "Shoulders & Core", "Chest & Triceps", "Full Body Conditioning", "Rest"]

    split = []
    for day_name, focus in zip(week_days, focuses):
        if focus in {"Rest", "Active Recovery"}:
            split.append(
                {
                    "day": day_name,
                    "focus": focus,
                    "duration_minutes": 20 if focus == "Active Recovery" else 0,
                    "is_rest_day": True,
                    "exercises": [],
                }
            )
        else:
            split.append(
                {
                    "day": day_name,
                    "focus": focus,
                    "duration_minutes": duration,
                    "is_rest_day": False,
                    "exercises": templates_by_focus[focus],
                }
            )
    return split


def _build_diet_plan(assessment: FitnessAssessment, calories: int, protein_g: int) -> dict:
    pref = assessment.diet_preference
    allergies = (assessment.allergies or "").strip()

    if pref == "Vegetarian":
        meals = [
            {"meal": "Breakfast", "items": "3 Idlis + Sambar + 150g Low-Fat Curd / Sprouts", "alternatives": "2 Oats Chilla + Mint Chutney"},
            {"meal": "Mid-Morning", "items": "1 Seasonal Fruit (Guava/Apple) + 8 Soaked Almonds", "alternatives": "Buttermilk + Roasted Chana"},
            {"meal": "Lunch", "items": "Steamed Rice / 2 Chapati + Dal Tadka + 100g Paneer Bhurji + Mixed Veg Sabzi", "alternatives": "Curd Rice + Soya Chunk Stir-fry"},
            {"meal": "Evening Snack", "items": "1 Bowl Chana Sundal + Green Tea", "alternatives": "Sprouted Moong Salad"},
            {"meal": "Dinner", "items": "2 Multigrain Chapati + Grilled Tofu/Paneer + Steamed Vegetables", "alternatives": "2 Ragi Dosa + Sambar + Paneer"},
        ]
    elif pref == "Eggetarian":
        meals = [
            {"meal": "Breakfast", "items": "3 Idlis + Sambar + 3 Boiled Egg Whites & 1 Whole Egg", "alternatives": "2 Ragi Dosa + Egg Bhurji"},
            {"meal": "Mid-Morning", "items": "1 Banana/Papaya + 6 Almonds", "alternatives": "Sprouts + Lemon"},
            {"meal": "Lunch", "items": "Rice + Dal + 100g Paneer or 2 Egg Curry + Stir-fried Greens", "alternatives": "2 Chapati + Rajma + Curd"},
            {"meal": "Evening Snack", "items": "Chana Sundal + Black Coffee/Tea", "alternatives": "2 Boiled Eggs + Cucumber"},
            {"meal": "Dinner", "items": "2 Chapati + 120g Paneer/Soya + Clear Vegetable Soup", "alternatives": "Vegetable Khichdi + Egg Omelette"},
        ]
    elif pref == "Vegan":
        meals = [
            {"meal": "Breakfast", "items": "3 Idlis + Sambar + 150ml Soy Milk", "alternatives": "Oats cooked with Soy Milk + Chia Seeds"},
            {"meal": "Mid-Morning", "items": "1 Fruit + Roasted Peanuts", "alternatives": "Coconut Water + Makhana"},
            {"meal": "Lunch", "items": "Rice + Rajma/Chole + 100g Tofu Bhurji + Greens", "alternatives": "2 Chapati + Soya Chunk Curry"},
            {"meal": "Evening Snack", "items": "Black Chana Sundal + Herbal Tea", "alternatives": "Peanut Butter Toast"},
            {"meal": "Dinner", "items": "2 Chapati + Dal + Grilled Tofu & Vegetables", "alternatives": "Quinoa / Millet Pongal + Sambar"},
        ]
    else:  # Non-Vegetarian
        meals = [
            {"meal": "Breakfast", "items": "3 Idlis + Sambar + 3 Egg Omelette", "alternatives": "2 Dosa + Boiled Eggs"},
            {"meal": "Mid-Morning", "items": "1 Seasonal Fruit + 8 Almonds", "alternatives": "Buttermilk + Roasted Chana"},
            {"meal": "Lunch", "items": "Steamed Rice + Dal + 150g Grilled Chicken Breast / Fish + Poriyal", "alternatives": "2 Chapati + Chicken Curry (light oil)"},
            {"meal": "Evening Snack", "items": "Chana Sundal or 2 Boiled Egg Whites", "alternatives": "Whey / Boiled Sprouts"},
            {"meal": "Dinner", "items": "2 Chapati + 150g Tandoori Chicken / Fish + Cucumber Salad", "alternatives": "Millet Bowl + Grilled Chicken"},
        ]

    return {
        "diet_preference": pref,
        "budget": assessment.food_budget or "Moderate",
        "allergies_noted": allergies or "None",
        "daily_calories": calories,
        "protein_target_g": protein_g,
        "meals": meals,
        "disclaimer": DIET_DISCLAIMER,
    }


def save_onboarding_assessment(
    db: Session,
    member: MemberProfile,
    payload: OnboardingAssessmentRequest,
) -> tuple[FitnessAssessment, AIFitnessPlan | None]:
    tz = get_gym_timezone(db, member.gym_id)
    today = gym_today(tz)
    now = utc_now()

    assessment = (
        db.query(FitnessAssessment)
        .filter(FitnessAssessment.member_id == member.id)
        .first()
    )
    if not assessment:
        assessment = FitnessAssessment(gym_id=member.gym_id, member_id=member.id)
        db.add(assessment)

    assessment.is_completed = True
    assessment.completed_at = now
    assessment.age = payload.age
    assessment.gender = payload.gender
    assessment.date_of_birth = payload.date_of_birth
    assessment.height_cm = payload.height_cm
    assessment.weight_kg = payload.weight_kg
    assessment.waist_cm = payload.waist_cm
    assessment.chest_cm = payload.chest_cm
    assessment.hips_cm = payload.hips_cm
    assessment.primary_goal = payload.primary_goal
    assessment.experience_level = payload.experience_level
    assessment.sleep_hours = payload.sleep_hours
    assessment.daily_activity_level = payload.daily_activity_level
    assessment.work_routine = payload.work_routine
    assessment.diet_preference = payload.diet_preference
    assessment.allergies = payload.allergies
    assessment.food_preferences = payload.food_preferences
    assessment.food_budget = payload.food_budget
    assessment.preferred_workout_time = payload.preferred_workout_time
    assessment.days_per_week = payload.days_per_week
    assessment.session_duration_minutes = payload.session_duration_minutes
    assessment.injuries_or_limitations = payload.injuries_or_limitations
    assessment.medical_notes = payload.medical_notes
    assessment.progress_photo_consent = payload.progress_photo_consent

    # Sync profile baseline
    member.fitness_goal = payload.primary_goal
    member.gender = payload.gender
    member.date_of_birth = payload.date_of_birth
    member.height_cm = payload.height_cm
    member.weight_kg = payload.weight_kg

    # Record baseline measurement entry if none recorded today
    existing_m = (
        db.query(FitnessMeasurement)
        .filter(FitnessMeasurement.member_id == member.id, FitnessMeasurement.recorded_date == today)
        .first()
    )
    if not existing_m:
        db.add(
            FitnessMeasurement(
                gym_id=member.gym_id,
                member_id=member.id,
                recorded_by_user_id=member.user_id,
                recorded_date=today,
                weight_kg=payload.weight_kg,
                waist_cm=payload.waist_cm,
                chest_cm=payload.chest_cm,
                hips_cm=payload.hips_cm,
                notes="Onboarding baseline assessment measurement",
            )
        )

    db.flush()

    generated_plan = None
    if payload.auto_generate_plan:
        generated_plan = generate_fitmind_plan(db, member, assessment)

    db.commit()
    db.refresh(assessment)
    if generated_plan:
        db.refresh(generated_plan)
    return assessment, generated_plan


def generate_fitmind_plan(
    db: Session,
    member: MemberProfile,
    assessment: FitnessAssessment | None = None,
) -> AIFitnessPlan:
    if not assessment:
        assessment = (
            db.query(FitnessAssessment)
            .filter(FitnessAssessment.member_id == member.id)
            .first()
        )
    if not assessment or not assessment.is_completed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Member must complete the fitness onboarding assessment before generating a FITMIND plan",
        )

    trainer_link = (
        db.query(TrainerClient)
        .options(joinedload(TrainerClient.trainer).joinedload(TrainerProfile.user))
        .filter(
            TrainerClient.member_id == member.id,
            TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
        )
        .first()
    )

    latest_version = (
        db.query(func.max(AIFitnessPlan.version))
        .filter(AIFitnessPlan.member_id == member.id)
        .scalar()
        or 0
    )

    calories, protein_g, carbs_g, fats_g = _calculate_macros(assessment)
    workout_split = _build_workout_split(assessment)
    diet_plan = _build_diet_plan(assessment, calories, protein_g)

    daily_routine = {
        "preferred_workout_time": assessment.preferred_workout_time or "Morning",
        "target_sleep_hours": float(assessment.sleep_hours or 7.5),
        "hydration_liters": round(float(assessment.weight_kg or 70) * 0.04, 1),
        "daily_steps_target": 8500 if assessment.primary_goal == "Fat Loss" else 7000,
    }

    start_wt = float(assessment.weight_kg or 70)
    delta_12w = -4.5 if assessment.primary_goal == "Fat Loss" else (2.5 if assessment.primary_goal == "Muscle Gain" else 0.0)
    milestones = [
        {"week": 4, "target_weight_kg": round(start_wt + delta_12w * 0.33, 1), "focus": "Form mastery & routine consistency"},
        {"week": 8, "target_weight_kg": round(start_wt + delta_12w * 0.66, 1), "focus": "Progressive overload & macro adherence"},
        {"week": 12, "target_weight_kg": round(start_wt + delta_12w, 1), "focus": "Re-assessment & next phase progression"},
    ]

    reasoning = (
        f"Calibrated for {assessment.primary_goal} ({assessment.experience_level} level, "
        f"{assessment.days_per_week} days/week, {assessment.session_duration_minutes} min/session). "
        f"Diet tailored to {assessment.diet_preference} South/Indian home options targeting {calories} kcal "
        f"and {protein_g}g protein."
    )
    if assessment.injuries_or_limitations:
        reasoning += f" Adjusted exercises for limitations: {assessment.injuries_or_limitations}."

    plan = AIFitnessPlan(
        gym_id=member.gym_id,
        member_id=member.id,
        trainer_id=trainer_link.trainer_id if trainer_link else None,
        assessment_id=assessment.id,
        version=latest_version + 1,
        status=AIPlanStatus.DRAFT_TRAINER_REVIEW.value,
        title=f"FITMIND {assessment.primary_goal} Plan (v{latest_version + 1})",
        goal_summary=f"{assessment.primary_goal} · {assessment.experience_level} · {assessment.days_per_week}d/wk",
        daily_calorie_target=calories,
        protein_target_g=protein_g,
        carbs_target_g=carbs_g,
        fats_target_g=fats_g,
        workout_split_json=json.dumps(workout_split),
        diet_plan_json=json.dumps(diet_plan),
        daily_routine_json=json.dumps(daily_routine),
        progress_milestones_json=json.dumps(milestones),
        ai_reasoning=reasoning,
    )
    db.add(plan)
    db.flush()

    if trainer_link and trainer_link.trainer:
        create_notification(
            db=db,
            user_id=trainer_link.trainer.user_id,
            title="FITMIND AI Plan Ready for Review",
            message=f"{member.user.full_name} generated '{plan.title}'. Review and approve before member acceptance.",
            category="fitmind",
            link="/trainer/fitmind",
            gym_id=member.gym_id,
        )

    db.commit()
    db.refresh(plan)
    return plan


def trainer_review_fitmind_plan(
    db: Session,
    trainer: TrainerProfile,
    plan_id: int,
    payload: TrainerPlanReviewRequest,
) -> AIFitnessPlan:
    plan = (
        db.query(AIFitnessPlan)
        .options(joinedload(AIFitnessPlan.member).joinedload(MemberProfile.user))
        .filter(AIFitnessPlan.id == plan_id, AIFitnessPlan.gym_id == trainer.gym_id)
        .first()
    )
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="FITMIND plan not found")

    # Verify trainer is connected to member
    link = (
        db.query(TrainerClient)
        .filter(
            TrainerClient.trainer_id == trainer.id,
            TrainerClient.member_id == plan.member_id,
            TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
        )
        .first()
    )
    if not link:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not connected with this member")

    plan.trainer_id = trainer.id
    if payload.title:
        plan.title = payload.title.strip()
    if payload.daily_calorie_target is not None:
        plan.daily_calorie_target = payload.daily_calorie_target
    if payload.protein_target_g is not None:
        plan.protein_target_g = payload.protein_target_g
    if payload.carbs_target_g is not None:
        plan.carbs_target_g = payload.carbs_target_g
    if payload.fats_target_g is not None:
        plan.fats_target_g = payload.fats_target_g
    if payload.workout_split is not None:
        plan.workout_split_json = json.dumps(payload.workout_split)
    if payload.diet_plan is not None:
        plan.diet_plan_json = json.dumps(payload.diet_plan)

    plan.trainer_notes = payload.trainer_notes
    plan.trainer_reviewed_at = utc_now()

    if payload.approve:
        plan.status = AIPlanStatus.PENDING_MEMBER_ACCEPTANCE.value
        decision = "approved"
        create_notification(
            db=db,
            user_id=plan.member.user_id,
            title="FITMIND Plan Reviewed by Trainer!",
            message=f"Trainer {trainer.user.full_name} approved '{plan.title}'. Open FITMIND to review and accept it.",
            category="fitmind",
            link="/member/fitmind",
            gym_id=plan.gym_id,
        )
    else:
        plan.status = AIPlanStatus.REJECTED.value
        decision = "rejected"

    db.add(
        AIPlanReview(
            plan_id=plan.id,
            reviewer_user_id=trainer.user_id,
            reviewer_role="trainer",
            decision=decision,
            comments=payload.trainer_notes,
        )
    )
    db.commit()
    db.refresh(plan)
    return plan


def member_respond_fitmind_plan(
    db: Session,
    member: MemberProfile,
    plan_id: int,
    payload: MemberPlanResponseRequest,
) -> AIFitnessPlan:
    plan = (
        db.query(AIFitnessPlan)
        .options(joinedload(AIFitnessPlan.trainer).joinedload(TrainerProfile.user))
        .filter(AIFitnessPlan.id == plan_id, AIFitnessPlan.member_id == member.id)
        .first()
    )
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="FITMIND plan not found")

    if plan.status != AIPlanStatus.PENDING_MEMBER_ACCEPTANCE.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Plan must be approved by a trainer before member acceptance",
        )

    if payload.accept:
        # Supersede prior active plans
        (
            db.query(AIFitnessPlan)
            .filter(
                AIFitnessPlan.member_id == member.id,
                AIFitnessPlan.id != plan.id,
                AIFitnessPlan.status == AIPlanStatus.ACTIVE.value,
            )
            .update({"status": AIPlanStatus.SUPERSEDED.value})
        )
        plan.status = AIPlanStatus.ACTIVE.value
        plan.member_accepted_at = utc_now()
        decision = "accepted"
        if plan.trainer:
            create_notification(
                db=db,
                user_id=plan.trainer.user_id,
                title="Member Accepted FITMIND Plan",
                message=f"{member.user.full_name} accepted '{plan.title}'. Plan is now active.",
                category="fitmind",
                link="/trainer/fitmind",
                gym_id=plan.gym_id,
            )
    else:
        plan.status = AIPlanStatus.DRAFT_TRAINER_REVIEW.value
        decision = "changes_requested"
        if plan.trainer:
            create_notification(
                db=db,
                user_id=plan.trainer.user_id,
                title="Member Requested Plan Changes",
                message=f"{member.user.full_name} requested changes on '{plan.title}': {payload.comments or 'Check comments'}",
                category="fitmind",
                link="/trainer/fitmind",
                gym_id=plan.gym_id,
            )

    db.add(
        AIPlanReview(
            plan_id=plan.id,
            reviewer_user_id=member.user_id,
            reviewer_role="member",
            decision=decision,
            comments=payload.comments,
        )
    )
    db.commit()
    db.refresh(plan)
    return plan


def analyze_client_progress(
    db: Session,
    trainer: TrainerProfile,
    member: MemberProfile,
) -> FitnessProgressReport:
    tz = get_gym_timezone(db, member.gym_id)
    today = gym_today(tz)
    streaks = calculate_streaks(db, member, today=today)

    measurements = (
        db.query(FitnessMeasurement)
        .filter(FitnessMeasurement.member_id == member.id)
        .order_by(FitnessMeasurement.recorded_date.asc())
        .all()
    )
    weight_delta = None
    if len(measurements) >= 2 and measurements[0].weight_kg and measurements[-1].weight_kg:
        weight_delta = float(measurements[-1].weight_kg - measurements[0].weight_kg)

    total_assigned = (
        db.query(func.count(DailyWorkout.id))
        .filter(
            DailyWorkout.member_id == member.id,
            DailyWorkout.is_rest_day.is_(False),
            DailyWorkout.workout_date >= today - timedelta(days=30),
        )
        .scalar()
        or 0
    )
    verified_count = (
        db.query(func.count(DailyWorkout.id))
        .filter(
            DailyWorkout.member_id == member.id,
            DailyWorkout.is_rest_day.is_(False),
            DailyWorkout.workout_date >= today - timedelta(days=30),
            DailyWorkout.status.in_([WorkoutStatus.VERIFIED.value, WorkoutStatus.COMPLETED.value]),
        )
        .scalar()
        or 0
    )

    att_rate = streaks["attendance_percentage"]
    if streaks["total_leave"] >= 3 or att_rate < 65:
        status_label = "attendance_inconsistent"
        summary = f"Attendance is {att_rate}% with {streaks['total_leave']} missed day(s)."
        recommendation = "Schedule a check-in call and adjust weekly days/slot timing to restore consistency."
    elif weight_delta is not None and (
        (member.fitness_goal == "Fat Loss" and weight_delta <= -0.5)
        or (member.fitness_goal == "Muscle Gain" and weight_delta >= 0.5)
    ):
        status_label = "progress_steady"
        summary = f"Progress is steady ({weight_delta:+.1f} kg change) with {att_rate}% attendance and {streaks['current_streak']}d streak."
        recommendation = "Maintain current calorie/macro target; increase primary compound loads by 2.5 kg."
    elif verified_count >= 5 and att_rate >= 80:
        status_label = "performance_improved"
        summary = f"Workout performance improved ({verified_count}/{total_assigned} sessions verified in 30d)."
        recommendation = "Consider advancing sets/reps or generating next-phase FITMIND progression for review."
    else:
        status_label = "plan_review_recommended"
        summary = f"Current streak {streaks['current_streak']}d; {verified_count}/{total_assigned} workouts verified recently."
        recommendation = "Review member's measurement log and discuss workout difficulty before updating plan."

    report = FitnessProgressReport(
        gym_id=member.gym_id,
        member_id=member.id,
        trainer_id=trainer.id,
        report_date=today,
        status_label=status_label,
        summary=summary,
        recommended_changes=recommendation,
        trainer_acknowledged=False,
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return report


def serialize_fitmind_plan(plan: AIFitnessPlan) -> dict:
    return {
        "id": plan.id,
        "member_id": plan.member_id,
        "member_name": plan.member.user.full_name if plan.member and plan.member.user else None,
        "trainer_id": plan.trainer_id,
        "trainer_name": plan.trainer.user.full_name if plan.trainer and plan.trainer.user else None,
        "version": plan.version,
        "status": plan.status,
        "title": plan.title,
        "goal_summary": plan.goal_summary,
        "daily_calorie_target": plan.daily_calorie_target,
        "protein_target_g": plan.protein_target_g,
        "carbs_target_g": plan.carbs_target_g,
        "fats_target_g": plan.fats_target_g,
        "workout_split": json.loads(plan.workout_split_json),
        "diet_plan": json.loads(plan.diet_plan_json),
        "daily_routine": json.loads(plan.daily_routine_json),
        "progress_milestones": json.loads(plan.progress_milestones_json),
        "ai_reasoning": plan.ai_reasoning,
        "trainer_notes": plan.trainer_notes,
        "trainer_reviewed_at": plan.trainer_reviewed_at,
        "member_accepted_at": plan.member_accepted_at,
        "created_at": plan.created_at,
    }
