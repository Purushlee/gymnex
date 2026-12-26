import calendar
from datetime import date, timezone
from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.core.constants import AttendanceStatus, RewardStatus, TrainerClientStatus, WorkoutStatus
from app.database.session import get_db
from app.dependencies.auth import get_current_member_profile
from app.models.attendance import AttendanceLog, MemberReward
from app.models.fitmind import AIFitnessPlan, FitnessAssessment
from app.models.membership import Payment, Subscription
from app.models.profiles import MemberProfile, TrainerClient, TrainerProfile
from app.models.user import GymSettings, User
from app.models.verification import FitnessMeasurement
from app.models.workout import DailyWorkout, WorkoutExercise
from app.schemas.member import (
    CompleteSetRequest,
    MemberPaymentOut,
    MemberProfileUpdate,
    PaymentSubmitRequest,
    TrainerRequestCreate,
)
from app.schemas.verification import MeasurementCreateRequest, SubmitVerificationRequest
from app.services.attendance_service import calculate_streaks, get_gym_timezone
from app.services.notification_service import create_notification
from app.services.payment_service import submit_member_payment, sync_expired_subscriptions
from app.services.workout_service import finish_member_workout, serialize_workout, toggle_workout_set
from app.utils.time import gym_today, utc_now

router = APIRouter(tags=["Member"])


def _get_current_trainer_link(db: Session, member_id: int) -> TrainerClient | None:
    return (
        db.query(TrainerClient)
        .options(joinedload(TrainerClient.trainer).joinedload(TrainerProfile.user))
        .filter(
            TrainerClient.member_id == member_id,
            TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
        )
        .first()
    )


@router.get("/member/dashboard")
def member_dashboard(
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    sync_expired_subscriptions(db, member.gym_id)
    tz_name = get_gym_timezone(db, member.gym_id)
    today = gym_today(tz_name)
    streaks = calculate_streaks(db, member, today=today)
    db.commit()

    sub = (
        db.query(Subscription)
        .filter(Subscription.member_id == member.id)
        .order_by(Subscription.created_at.desc())
        .first()
    )
    trainer_link = _get_current_trainer_link(db, member.id)
    today_workout = (
        db.query(DailyWorkout)
        .options(
            joinedload(DailyWorkout.trainer).joinedload(TrainerProfile.user),
            joinedload(DailyWorkout.member).joinedload(MemberProfile.user),
            joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets),
        )
        .filter(DailyWorkout.member_id == member.id, DailyWorkout.workout_date == today)
        .first()
    )
    completed_workouts_count = (
        db.query(DailyWorkout)
        .filter(
            DailyWorkout.member_id == member.id,
            DailyWorkout.status.in_([WorkoutStatus.COMPLETED.value, WorkoutStatus.VERIFIED.value]),
            DailyWorkout.is_rest_day.is_(False),
        )
        .count()
    )
    assessment = (
        db.query(FitnessAssessment)
        .filter(FitnessAssessment.member_id == member.id)
        .first()
    )
    active_ai_plan = (
        db.query(AIFitnessPlan)
        .filter(AIFitnessPlan.member_id == member.id, AIFitnessPlan.status == "active")
        .order_by(AIFitnessPlan.version.desc())
        .first()
    )
    available_rewards = (
        db.query(MemberReward)
        .filter(MemberReward.member_id == member.id, MemberReward.status == RewardStatus.AVAILABLE.value)
        .order_by(MemberReward.milestone_days.asc())
        .all()
    )

    return {
        "member": {
            "id": member.id,
            "member_code": member.member_code,
            "full_name": member.user.full_name,
            "fitness_goal": member.fitness_goal,
            "profile_photo_url": member.profile_photo_url,
        },
        "subscription": {
            "status": sub.status if sub else "none",
            "plan_name": sub.plan_name_snapshot if sub else None,
            "start_date": sub.start_date if sub else None,
            "end_date": sub.end_date if sub else None,
        },
        "current_trainer": (
            {
                "id": trainer_link.trainer.id,
                "full_name": trainer_link.trainer.user.full_name,
                "specialization": trainer_link.trainer.specialization,
            }
            if trainer_link and trainer_link.trainer
            else None
        ),
        "today_workout": serialize_workout(today_workout, db) if today_workout else None,
        "onboarding_completed": bool(assessment and assessment.is_completed),
        "active_ai_plan_id": active_ai_plan.id if active_ai_plan else None,
        "active_ai_plan_title": active_ai_plan.title if active_ai_plan else None,
        "stats": {
            "current_streak": streaks["current_streak"],
            "longest_streak": streaks["longest_streak"],
            "total_completed_workouts": completed_workouts_count,
            "attendance_percentage": streaks["attendance_percentage"],
            "available_rewards_count": len(available_rewards),
        },
        "available_rewards": [
            {
                "id": r.id,
                "milestone_days": r.milestone_days,
                "title": r.title,
                "reward_value": r.reward_value,
                "status": r.status,
            }
            for r in available_rewards
        ],
    }


@router.get("/member/profile")
def get_member_profile(
    member: MemberProfile = Depends(get_current_member_profile),
):
    return {
        "id": member.id,
        "member_code": member.member_code,
        "full_name": member.user.full_name,
        "email": member.user.email,
        "phone": member.user.phone,
        "fitness_goal": member.fitness_goal,
        "date_of_birth": member.date_of_birth,
        "gender": member.gender,
        "height_cm": float(member.height_cm) if member.height_cm is not None else None,
        "weight_kg": float(member.weight_kg) if member.weight_kg is not None else None,
        "profile_photo_url": member.profile_photo_url,
        "emergency_contact": member.emergency_contact,
    }


@router.put("/member/profile")
def update_member_profile(
    payload: MemberProfileUpdate,
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        member.user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        member.user.phone = payload.phone.strip()
    for field in (
        "fitness_goal",
        "date_of_birth",
        "gender",
        "height_cm",
        "weight_kg",
        "profile_photo_url",
        "emergency_contact",
    ):
        val = getattr(payload, field)
        if val is not None:
            setattr(member, field, val)

    db.commit()
    db.refresh(member)
    return get_member_profile(member)


@router.get("/members/me/subscription")
def get_my_subscription(
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    sync_expired_subscriptions(db, member.gym_id)
    subs = (
        db.query(Subscription)
        .filter(Subscription.member_id == member.id)
        .order_by(Subscription.created_at.desc())
        .all()
    )
    payments = (
        db.query(Payment)
        .filter(Payment.member_id == member.id)
        .order_by(Payment.submitted_at.desc())
        .all()
    )
    active_sub = next((s for s in subs if s.status == "active"), subs[0] if subs else None)
    return {
        "current_subscription": (
            {
                "id": active_sub.id,
                "plan_name": active_sub.plan_name_snapshot,
                "duration_days": active_sub.duration_days_snapshot,
                "amount": float(active_sub.amount_snapshot),
                "start_date": active_sub.start_date,
                "end_date": active_sub.end_date,
                "status": active_sub.status,
                "payment_id": active_sub.payment_id,
            }
            if active_sub
            else None
        ),
        "subscription_history": [
            {
                "id": s.id,
                "plan_name": s.plan_name_snapshot,
                "duration_days": s.duration_days_snapshot,
                "amount": float(s.amount_snapshot),
                "start_date": s.start_date,
                "end_date": s.end_date,
                "status": s.status,
                "payment_id": s.payment_id,
                "created_at": s.created_at,
            }
            for s in subs
        ],
        "payments": [
            MemberPaymentOut(
                id=p.id,
                plan_id=p.plan_id,
                plan_name=p.plan_name_snapshot,
                duration_days=p.duration_days_snapshot,
                amount=p.amount,
                utr_number=p.utr_number,
                payment_method=p.payment_method,
                status=p.status,
                receipt_number=p.receipt_number,
                submitted_at=p.submitted_at,
                reviewed_at=p.reviewed_at,
                rejection_reason=p.rejection_reason,
                notes=p.notes,
            )
            for p in payments
        ],
    }


@router.post("/payments", response_model=MemberPaymentOut, status_code=status.HTTP_201_CREATED)
def submit_payment(
    payload: PaymentSubmitRequest,
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    p = submit_member_payment(db, member, payload.plan_id, payload.utr_number, payload.notes)
    return MemberPaymentOut(
        id=p.id,
        plan_id=p.plan_id,
        plan_name=p.plan_name_snapshot,
        duration_days=p.duration_days_snapshot,
        amount=p.amount,
        utr_number=p.utr_number,
        payment_method=p.payment_method,
        status=p.status,
        receipt_number=p.receipt_number,
        submitted_at=p.submitted_at,
        reviewed_at=p.reviewed_at,
        rejection_reason=p.rejection_reason,
        notes=p.notes,
    )


@router.get("/member/payments", response_model=list[MemberPaymentOut])
def list_my_payments(
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    payments = (
        db.query(Payment)
        .filter(Payment.member_id == member.id)
        .order_by(Payment.submitted_at.desc())
        .all()
    )
    return [
        MemberPaymentOut(
            id=p.id,
            plan_id=p.plan_id,
            plan_name=p.plan_name_snapshot,
            duration_days=p.duration_days_snapshot,
            amount=p.amount,
            utr_number=p.utr_number,
            payment_method=p.payment_method,
            status=p.status,
            receipt_number=p.receipt_number,
            submitted_at=p.submitted_at,
            reviewed_at=p.reviewed_at,
            rejection_reason=p.rejection_reason,
            notes=p.notes,
        )
        for p in payments
    ]


@router.get("/member/trainers")
def browse_trainers(
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    trainers = (
        db.query(TrainerProfile)
        .join(User, TrainerProfile.user_id == User.id)
        .options(joinedload(TrainerProfile.user))
        .filter(TrainerProfile.gym_id == member.gym_id, User.is_active.is_(True))
        .order_by(TrainerProfile.experience_years.desc())
        .all()
    )
    my_links = (
        db.query(TrainerClient)
        .filter(TrainerClient.member_id == member.id)
        .order_by(TrainerClient.created_at.desc())
        .all()
    )
    latest_status_by_trainer: dict[int, str] = {}
    for link in my_links:
        if link.trainer_id not in latest_status_by_trainer:
            latest_status_by_trainer[link.trainer_id] = link.status

    return [
        {
            "id": t.id,
            "trainer_code": t.trainer_code,
            "full_name": t.user.full_name,
            "specialization": t.specialization,
            "experience_years": t.experience_years,
            "description": t.description,
            "profile_photo_url": t.profile_photo_url,
            "connection_status": latest_status_by_trainer.get(t.id, "none"),
        }
        for t in trainers
    ]


@router.post("/member/trainer-requests", status_code=status.HTTP_201_CREATED)
def send_trainer_request(
    payload: TrainerRequestCreate,
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    trainer = (
        db.query(TrainerProfile)
        .join(User, TrainerProfile.user_id == User.id)
        .options(joinedload(TrainerProfile.user))
        .filter(
            TrainerProfile.id == payload.trainer_id,
            TrainerProfile.gym_id == member.gym_id,
            User.is_active.is_(True),
        )
        .first()
    )
    if not trainer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trainer not found")

    existing_pending_or_active = (
        db.query(TrainerClient)
        .filter(
            TrainerClient.trainer_id == trainer.id,
            TrainerClient.member_id == member.id,
            TrainerClient.status.in_([TrainerClientStatus.PENDING.value, TrainerClientStatus.ACCEPTED.value]),
        )
        .first()
    )
    if existing_pending_or_active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"You already have a {existing_pending_or_active.status} connection with this trainer",
        )

    req = TrainerClient(
        gym_id=member.gym_id,
        trainer_id=trainer.id,
        member_id=member.id,
        status=TrainerClientStatus.PENDING.value,
        request_message=payload.request_message,
    )
    db.add(req)
    create_notification(
        db=db,
        user_id=trainer.user_id,
        title="New Client Coaching Request",
        message=f"{member.user.full_name} ({member.member_code}) requested you as their trainer.",
        category="trainer",
        link="/trainer/requests",
        gym_id=member.gym_id,
    )
    db.commit()
    db.refresh(req)
    return {"id": req.id, "status": req.status, "message": "Trainer request sent"}


@router.get("/member/my-trainer")
def get_my_trainer(
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    gym = db.query(GymSettings).filter(GymSettings.id == member.gym_id).first()
    allow_contact = gym.allow_trainer_contact_to_member if gym else True

    link = _get_current_trainer_link(db, member.id)
    if not link or not link.trainer:
        pending = (
            db.query(TrainerClient)
            .options(joinedload(TrainerClient.trainer).joinedload(TrainerProfile.user))
            .filter(
                TrainerClient.member_id == member.id,
                TrainerClient.status == TrainerClientStatus.PENDING.value,
            )
            .order_by(TrainerClient.created_at.desc())
            .first()
        )
        return {
            "trainer": None,
            "pending_request": (
                {
                    "trainer_id": pending.trainer_id,
                    "trainer_name": pending.trainer.user.full_name,
                    "status": pending.status,
                    "created_at": pending.created_at,
                }
                if pending and pending.trainer
                else None
            ),
            "workouts": [],
        }

    t = link.trainer
    workouts = (
        db.query(DailyWorkout)
        .options(
            joinedload(DailyWorkout.trainer).joinedload(TrainerProfile.user),
            joinedload(DailyWorkout.member).joinedload(MemberProfile.user),
            joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets),
        )
        .filter(DailyWorkout.member_id == member.id, DailyWorkout.trainer_id == t.id)
        .order_by(DailyWorkout.workout_date.desc())
        .limit(20)
        .all()
    )

    return {
        "trainer": {
            "id": t.id,
            "trainer_code": t.trainer_code,
            "full_name": t.user.full_name,
            "specialization": t.specialization,
            "experience_years": t.experience_years,
            "description": t.description,
            "profile_photo_url": t.profile_photo_url,
            "phone": t.user.phone if allow_contact else None,
            "email": t.user.email if allow_contact else None,
            "connection_status": link.status,
            "connected_since": link.responded_at or link.created_at,
        },
        "pending_request": None,
        "workouts": [serialize_workout(w) for w in workouts],
    }


@router.get("/member/workouts/today")
def get_today_workout(
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    tz_name = get_gym_timezone(db, member.gym_id)
    today = gym_today(tz_name)
    workout = (
        db.query(DailyWorkout)
        .options(
            joinedload(DailyWorkout.trainer).joinedload(TrainerProfile.user),
            joinedload(DailyWorkout.member).joinedload(MemberProfile.user),
            joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets),
        )
        .filter(DailyWorkout.member_id == member.id, DailyWorkout.workout_date == today)
        .first()
    )
    if not workout:
        return {"workout": None, "today": today}
    return {"workout": serialize_workout(workout, db), "today": today}


@router.post("/member/workouts/{workout_id}/sets/{set_id}/complete")
def complete_workout_set(
    workout_id: int,
    set_id: int,
    payload: CompleteSetRequest,
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    workout = toggle_workout_set(
        db=db,
        member=member,
        workout_id=workout_id,
        set_id=set_id,
        completed=payload.completed,
        actual_reps=payload.actual_reps,
        weight_kg=payload.weight_kg,
    )
    return serialize_workout(workout, db)


@router.post("/member/workouts/{workout_id}/finish")
def finish_workout(
    workout_id: int,
    payload: SubmitVerificationRequest | None = Body(default=None),
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    result = finish_member_workout(
        db,
        member,
        workout_id,
        member_notes=payload.member_notes if payload else None,
    )
    msg = (
        "Workout already verified!"
        if result["attendance_status"] == AttendanceStatus.PRESENT.value
        else "Workout submitted for trainer verification!"
    )
    return {
        "message": msg,
        "attendance_status": result["attendance_status"],
        "streaks": result["streaks"],
        "workout": serialize_workout(result["workout"], db),
    }


@router.get("/member/workout-history")
def get_workout_history(
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    workouts = (
        db.query(DailyWorkout)
        .options(
            joinedload(DailyWorkout.trainer).joinedload(TrainerProfile.user),
            joinedload(DailyWorkout.member).joinedload(MemberProfile.user),
            joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets),
        )
        .filter(DailyWorkout.member_id == member.id)
        .order_by(DailyWorkout.workout_date.desc())
        .limit(60)
        .all()
    )
    return [serialize_workout(w, db) for w in workouts]


@router.get("/member/measurements")
def member_list_measurements(
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(FitnessMeasurement)
        .filter(FitnessMeasurement.member_id == member.id)
        .order_by(FitnessMeasurement.recorded_date.desc(), FitnessMeasurement.created_at.desc())
        .all()
    )
    return [
        {
            "id": r.id,
            "recorded_date": r.recorded_date,
            "weight_kg": float(r.weight_kg) if r.weight_kg is not None else None,
            "waist_cm": float(r.waist_cm) if r.waist_cm is not None else None,
            "chest_cm": float(r.chest_cm) if r.chest_cm is not None else None,
            "hips_cm": float(r.hips_cm) if r.hips_cm is not None else None,
            "arms_cm": float(r.arms_cm) if r.arms_cm is not None else None,
            "body_fat_pct": float(r.body_fat_pct) if r.body_fat_pct is not None else None,
            "notes": r.notes,
            "photo_url": r.photo_url,
            "photo_consent": r.photo_consent,
        }
        for r in rows
    ]


@router.post("/member/measurements", status_code=status.HTTP_201_CREATED)
def member_add_measurement(
    payload: MeasurementCreateRequest,
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    tz = get_gym_timezone(db, member.gym_id)
    if payload.photo_url and not payload.photo_consent:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit consent is required to store progress photos",
        )
    m = FitnessMeasurement(
        gym_id=member.gym_id,
        member_id=member.id,
        recorded_by_user_id=member.user_id,
        recorded_date=payload.recorded_date or gym_today(tz),
        weight_kg=payload.weight_kg,
        waist_cm=payload.waist_cm,
        chest_cm=payload.chest_cm,
        hips_cm=payload.hips_cm,
        arms_cm=payload.arms_cm,
        body_fat_pct=payload.body_fat_pct,
        notes=payload.notes,
        photo_url=payload.photo_url if payload.photo_consent else None,
        photo_consent=payload.photo_consent,
    )
    if payload.weight_kg is not None:
        member.weight_kg = payload.weight_kg
    db.add(m)
    db.commit()
    db.refresh(m)
    return {"id": m.id, "recorded_date": m.recorded_date, "message": "Measurement logged"}


@router.get("/member/attendance")
def get_member_attendance(
    year: int | None = Query(default=None),
    month: int | None = Query(default=None, ge=1, le=12),
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    tz_name = get_gym_timezone(db, member.gym_id)
    today = gym_today(tz_name)
    target_year = year or today.year
    target_month = month or today.month

    streaks = calculate_streaks(db, member, today=today)
    db.commit()

    _, num_days = calendar.monthrange(target_year, target_month)
    month_start = date(target_year, target_month, 1)
    month_end = date(target_year, target_month, num_days)

    logs = (
        db.query(AttendanceLog)
        .filter(
            AttendanceLog.member_id == member.id,
            AttendanceLog.attendance_date >= month_start,
            AttendanceLog.attendance_date <= month_end,
        )
        .all()
    )
    log_map = {log.attendance_date: log.status for log in logs}

    days = []
    for day_num in range(1, num_days + 1):
        d = date(target_year, target_month, day_num)
        days.append(
            {
                "date": d,
                "day": day_num,
                "status": log_map.get(d, AttendanceStatus.UNSCHEDULED.value),
                "is_today": d == today,
                "is_future": d > today,
            }
        )

    return {
        "year": target_year,
        "month": target_month,
        "today": today,
        "stats": streaks,
        "days": days,
    }


@router.get("/member/rewards")
def get_member_rewards(
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    streaks = calculate_streaks(db, member)
    db.commit()
    rewards = (
        db.query(MemberReward)
        .filter(MemberReward.member_id == member.id)
        .order_by(MemberReward.milestone_days.asc())
        .all()
    )
    return {
        "current_streak": streaks["current_streak"],
        "longest_streak": streaks["longest_streak"],
        "rewards": [
            {
                "id": r.id,
                "milestone_days": r.milestone_days,
                "title": r.title,
                "reward_type": r.reward_type,
                "reward_value": r.reward_value,
                "status": r.status,
                "generated_at": r.generated_at,
                "expires_at": r.expires_at,
                "redeemed_at": r.redeemed_at,
            }
            for r in rewards
        ],
    }


@router.post("/member/rewards/{reward_id}/redeem")
def redeem_member_reward(
    reward_id: int,
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    reward = (
        db.query(MemberReward)
        .filter(MemberReward.id == reward_id, MemberReward.member_id == member.id)
        .first()
    )
    if not reward:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reward not found")
    if reward.status != RewardStatus.AVAILABLE.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Reward is already {reward.status}",
        )
    if reward.expires_at:
        expires_utc = (
            reward.expires_at.replace(tzinfo=timezone.utc)
            if reward.expires_at.tzinfo is None
            else reward.expires_at
        )
        if expires_utc < utc_now():
            reward.status = RewardStatus.EXPIRED.value
            db.commit()
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Reward has expired")

    reward.status = RewardStatus.REDEEMED.value
    reward.redeemed_at = utc_now()
    db.commit()
    db.refresh(reward)
    return {"message": "Reward redeemed successfully!", "id": reward.id, "status": reward.status}
