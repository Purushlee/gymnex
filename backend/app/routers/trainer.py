import json
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.constants import AIPlanStatus, SubscriptionStatus, TrainerClientStatus, WorkoutStatus
from app.database.session import get_db
from app.dependencies.auth import get_current_trainer_profile
from app.models.attendance import AttendanceLog
from app.models.fitmind import AIFitnessPlan, FitnessAssessment, FitnessProgressReport
from app.models.membership import Subscription
from app.models.profiles import MemberProfile, TrainerClient, TrainerProfile
from app.models.verification import FitnessMeasurement, TrainerSessionNote, WorkoutVerification
from app.models.workout import (
    DailyWorkout,
    Exercise,
    WorkoutExercise,
    WorkoutTemplate,
    WorkoutTemplateExercise,
)
from app.schemas.owner import DietPlanCreateRequest
from app.schemas.trainer import (
    ClientMeasurementUpdate,
    ClientRequestAction,
    DailyWorkoutAssignRequest,
    ExerciseCreate,
    ExerciseOut,
    ExerciseUpdate,
    WorkoutTemplateCreate,
)
from app.schemas.verification import (
    MeasurementCreateRequest,
    TrainerNoteCreateRequest,
    WorkoutReviewRequest,
)
from app.services.attendance_service import calculate_streaks, get_gym_timezone
from app.services.fitmind_service import DIET_DISCLAIMER, serialize_fitmind_plan
from app.services.notification_service import create_notification
from app.services.verification_service import review_workout_verification
from app.services.workout_service import assign_daily_workout, serialize_workout
from app.utils.time import gym_today, utc_now

router = APIRouter(prefix="/trainer", tags=["Trainer"])


def _get_accepted_client(db: Session, trainer: TrainerProfile, member_id: int) -> MemberProfile:
    link = (
        db.query(TrainerClient)
        .filter(
            TrainerClient.trainer_id == trainer.id,
            TrainerClient.member_id == member_id,
            TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
        )
        .first()
    )
    if not link:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not connected with this member",
        )
    member = (
        db.query(MemberProfile)
        .options(joinedload(MemberProfile.user))
        .filter(MemberProfile.id == member_id, MemberProfile.gym_id == trainer.gym_id)
        .first()
    )
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")
    return member


@router.get("/dashboard")
def trainer_dashboard(
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    tz_name = get_gym_timezone(db, trainer.gym_id)
    today = gym_today(tz_name)

    active_clients = (
        db.query(func.count(TrainerClient.id))
        .filter(
            TrainerClient.trainer_id == trainer.id,
            TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
        )
        .scalar()
        or 0
    )
    pending_requests = (
        db.query(func.count(TrainerClient.id))
        .filter(
            TrainerClient.trainer_id == trainer.id,
            TrainerClient.status == TrainerClientStatus.PENDING.value,
        )
        .scalar()
        or 0
    )

    today_workouts = (
        db.query(DailyWorkout)
        .options(
            joinedload(DailyWorkout.member).joinedload(MemberProfile.user),
            joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets),
        )
        .filter(DailyWorkout.trainer_id == trainer.id, DailyWorkout.workout_date == today)
        .all()
    )
    completed_today = sum(
        1
        for w in today_workouts
        if w.status in {WorkoutStatus.COMPLETED.value, WorkoutStatus.VERIFIED.value}
    )
    incomplete_today = len(today_workouts) - completed_today

    pending_verifications = (
        db.query(func.count(WorkoutVerification.id))
        .filter(
            WorkoutVerification.trainer_id == trainer.id,
            WorkoutVerification.status == "pending_verification",
        )
        .scalar()
        or 0
    )
    pending_ai_reviews = (
        db.query(func.count(AIFitnessPlan.id))
        .filter(
            AIFitnessPlan.trainer_id == trainer.id,
            AIFitnessPlan.status == "draft_trainer_review",
        )
        .scalar()
        or 0
    )
    missed_workouts = (
        db.query(func.count(DailyWorkout.id))
        .filter(
            DailyWorkout.trainer_id == trainer.id,
            DailyWorkout.workout_date < today,
            DailyWorkout.is_rest_day.is_(False),
            DailyWorkout.status.in_(
                [WorkoutStatus.ASSIGNED.value, WorkoutStatus.IN_PROGRESS.value, WorkoutStatus.CORRECTION_NEEDED.value]
            ),
        )
        .scalar()
        or 0
    )

    recent_workouts = (
        db.query(DailyWorkout)
        .options(
            joinedload(DailyWorkout.member).joinedload(MemberProfile.user),
            joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets),
        )
        .filter(DailyWorkout.trainer_id == trainer.id)
        .order_by(DailyWorkout.updated_at.desc())
        .limit(8)
        .all()
    )

    return {
        "metrics": {
            "total_active_clients": active_clients,
            "pending_client_requests": pending_requests,
            "todays_assigned_workouts": len(today_workouts),
            "completed_workouts": completed_today,
            "incomplete_workouts": incomplete_today,
            "pending_verifications": pending_verifications,
            "pending_ai_reviews": pending_ai_reviews,
            "missed_workouts": missed_workouts,
        },
        "todays_workouts": [serialize_workout(w, db) for w in today_workouts],
        "recent_activity": [serialize_workout(w, db) for w in recent_workouts],
    }


@router.get("/clients")
def list_my_clients(
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    tz_name = get_gym_timezone(db, trainer.gym_id)
    today = gym_today(tz_name)

    links = (
        db.query(TrainerClient)
        .options(joinedload(TrainerClient.member).joinedload(MemberProfile.user))
        .filter(
            TrainerClient.trainer_id == trainer.id,
            TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
        )
        .order_by(TrainerClient.created_at.desc())
        .all()
    )

    clients = []
    for link in links:
        m = link.member
        streaks = calculate_streaks(db, m, today=today)
        sub = (
            db.query(Subscription)
            .filter(Subscription.member_id == m.id)
            .order_by(Subscription.created_at.desc())
            .first()
        )
        today_w = (
            db.query(DailyWorkout)
            .options(joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets))
            .filter(DailyWorkout.member_id == m.id, DailyWorkout.workout_date == today)
            .first()
        )
        last_completed = (
            db.query(DailyWorkout)
            .filter(
                DailyWorkout.member_id == m.id,
                DailyWorkout.status.in_([WorkoutStatus.COMPLETED.value, WorkoutStatus.VERIFIED.value]),
                DailyWorkout.is_rest_day.is_(False),
            )
            .order_by(DailyWorkout.workout_date.desc())
            .first()
        )
        total_w = db.query(func.count(DailyWorkout.id)).filter(DailyWorkout.member_id == m.id, DailyWorkout.is_rest_day.is_(False)).scalar() or 0
        done_w = (
            db.query(func.count(DailyWorkout.id))
            .filter(
                DailyWorkout.member_id == m.id,
                DailyWorkout.is_rest_day.is_(False),
                DailyWorkout.status.in_([WorkoutStatus.COMPLETED.value, WorkoutStatus.VERIFIED.value]),
            )
            .scalar()
            or 0
        )

        clients.append(
            {
                "member_id": m.id,
                "member_code": m.member_code,
                "full_name": m.user.full_name,
                "email": m.user.email,
                "phone": m.user.phone,
                "profile_photo_url": m.profile_photo_url,
                "fitness_goal": m.fitness_goal,
                "membership_status": sub.status if sub else "none",
                "today_workout_title": today_w.title if today_w else None,
                "today_workout_status": today_w.status if today_w else None,
                "last_workout_date": last_completed.workout_date if last_completed else None,
                "current_streak": streaks["current_streak"],
                "workout_completion_percentage": round((done_w / total_w) * 100, 1) if total_w > 0 else 0.0,
            }
        )
    db.commit()
    return clients


@router.get("/clients/{member_id}")
def get_client_details(
    member_id: int,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    member = _get_accepted_client(db, trainer, member_id)
    streaks = calculate_streaks(db, member)
    db.commit()

    sub = (
        db.query(Subscription)
        .filter(Subscription.member_id == member.id)
        .order_by(Subscription.created_at.desc())
        .first()
    )
    workouts = (
        db.query(DailyWorkout)
        .options(
            joinedload(DailyWorkout.trainer).joinedload(TrainerProfile.user),
            joinedload(DailyWorkout.member).joinedload(MemberProfile.user),
            joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets),
        )
        .filter(DailyWorkout.member_id == member.id)
        .order_by(DailyWorkout.workout_date.desc())
        .limit(30)
        .all()
    )
    attendance_logs = (
        db.query(AttendanceLog)
        .filter(AttendanceLog.member_id == member.id)
        .order_by(AttendanceLog.attendance_date.desc())
        .limit(30)
        .all()
    )

    return {
        "profile": {
            "id": member.id,
            "member_code": member.member_code,
            "full_name": member.user.full_name,
            "email": member.user.email,
            "phone": member.user.phone,
            "fitness_goal": member.fitness_goal,
            "gender": member.gender,
            "height_cm": float(member.height_cm) if member.height_cm is not None else None,
            "weight_kg": float(member.weight_kg) if member.weight_kg is not None else None,
            "body_measurements_json": member.body_measurements_json,
            "notes": member.notes,
            "profile_photo_url": member.profile_photo_url,
            "membership_status": sub.status if sub else "none",
            "membership_end_date": sub.end_date if sub else None,
        },
        "streaks": streaks,
        "workouts": [serialize_workout(w, db) for w in workouts],
        "assessment": (
            lambda a: {
                "is_completed": a.is_completed,
                "primary_goal": a.primary_goal,
                "experience_level": a.experience_level,
                "diet_preference": a.diet_preference,
                "allergies": a.allergies,
                "days_per_week": a.days_per_week,
                "session_duration_minutes": a.session_duration_minutes,
                "injuries_or_limitations": a.injuries_or_limitations,
                "sleep_hours": float(a.sleep_hours) if a.sleep_hours is not None else None,
                "daily_activity_level": a.daily_activity_level,
            }
            if a
            else None
        )(db.query(FitnessAssessment).filter(FitnessAssessment.member_id == member.id).first()),
        "attendance_history": [
            {
                "attendance_date": a.attendance_date,
                "status": a.status,
                "notes": a.notes,
            }
            for a in attendance_logs
        ],
    }


@router.put("/clients/{member_id}/progress-notes")
def update_client_progress_notes(
    member_id: int,
    payload: ClientMeasurementUpdate,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    member = _get_accepted_client(db, trainer, member_id)
    if payload.body_measurements_json is not None:
        member.body_measurements_json = payload.body_measurements_json
    if payload.notes is not None:
        member.notes = payload.notes
    db.commit()
    return {"message": "Client progress notes updated"}


@router.get("/requests")
def list_client_requests(
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    requests = (
        db.query(TrainerClient)
        .options(joinedload(TrainerClient.member).joinedload(MemberProfile.user))
        .filter(TrainerClient.trainer_id == trainer.id)
        .order_by(TrainerClient.created_at.desc())
        .all()
    )
    return [
        {
            "id": req.id,
            "member_id": req.member_id,
            "member_code": req.member.member_code,
            "member_name": req.member.user.full_name,
            "member_phone": req.member.user.phone,
            "fitness_goal": req.member.fitness_goal,
            "height_cm": float(req.member.height_cm) if req.member.height_cm is not None else None,
            "weight_kg": float(req.member.weight_kg) if req.member.weight_kg is not None else None,
            "profile_photo_url": req.member.profile_photo_url,
            "status": req.status,
            "request_message": req.request_message,
            "created_at": req.created_at,
            "responded_at": req.responded_at,
        }
        for req in requests
    ]


@router.patch("/requests/{request_id}")
def respond_to_client_request(
    request_id: int,
    payload: ClientRequestAction,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    req = (
        db.query(TrainerClient)
        .options(joinedload(TrainerClient.member))
        .filter(TrainerClient.id == request_id, TrainerClient.trainer_id == trainer.id)
        .first()
    )
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client request not found")

    if payload.action == "accept":
        # Disconnect any previously accepted trainer for this member so there is one clear active trainer
        other_active = (
            db.query(TrainerClient)
            .filter(
                TrainerClient.member_id == req.member_id,
                TrainerClient.id != req.id,
                TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
            )
            .all()
        )
        for other in other_active:
            other.status = TrainerClientStatus.DISCONNECTED.value
            other.responded_at = utc_now()

        req.status = TrainerClientStatus.ACCEPTED.value
        req.responded_at = utc_now()
        create_notification(
            db=db,
            user_id=req.member.user_id,
            title="Trainer Request Accepted!",
            message=f"Trainer {trainer.user.full_name} accepted your coaching request.",
            category="trainer",
            link="/member/my-trainer",
            gym_id=trainer.gym_id,
        )
    elif payload.action == "reject":
        req.status = TrainerClientStatus.REJECTED.value
        req.responded_at = utc_now()
        create_notification(
            db=db,
            user_id=req.member.user_id,
            title="Trainer Request Update",
            message=f"Trainer {trainer.user.full_name} could not accept your request at this time.",
            category="trainer",
            link="/member/find-trainer",
            gym_id=trainer.gym_id,
        )
    elif payload.action == "disconnect":
        req.status = TrainerClientStatus.DISCONNECTED.value
        req.responded_at = utc_now()

    db.commit()
    return {"message": f"Request updated to {req.status}", "status": req.status}


@router.get("/exercises", response_model=list[ExerciseOut])
def list_exercises(
    muscle_group: str | None = Query(default=None),
    search: str | None = Query(default=None),
    include_archived: bool = Query(default=False),
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    query = db.query(Exercise).filter(
        Exercise.gym_id == trainer.gym_id,
        (Exercise.is_global.is_(True)) | (Exercise.created_by_user_id == trainer.user_id),
    )
    if not include_archived:
        query = query.filter(Exercise.is_archived.is_(False))
    if muscle_group:
        query = query.filter(Exercise.muscle_group == muscle_group)
    exercises = query.order_by(Exercise.is_global.desc(), Exercise.name.asc()).all()

    if search:
        q = search.strip().lower()
        exercises = [
            e
            for e in exercises
            if q in e.name.lower() or q in e.muscle_group.lower() or q in (e.equipment or "").lower()
        ]

    return [
        ExerciseOut(
            id=ex.id,
            name=ex.name,
            muscle_group=ex.muscle_group,
            equipment=ex.equipment,
            difficulty=ex.difficulty,
            instructions=ex.instructions,
            default_sets=ex.default_sets,
            default_reps=ex.default_reps,
            default_rest_seconds=ex.default_rest_seconds,
            media_url=ex.media_url,
            thumbnail_url=ex.thumbnail_url,
            is_global=ex.is_global,
            created_by_user_id=ex.created_by_user_id,
            is_archived=ex.is_archived,
            can_edit=(not ex.is_global and ex.created_by_user_id == trainer.user_id),
            created_at=ex.created_at,
        )
        for ex in exercises
    ]


@router.post("/exercises", response_model=ExerciseOut, status_code=status.HTTP_201_CREATED)
def create_custom_exercise(
    payload: ExerciseCreate,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    ex = Exercise(
        gym_id=trainer.gym_id,
        name=payload.name.strip(),
        muscle_group=payload.muscle_group.strip(),
        equipment=payload.equipment,
        difficulty=payload.difficulty,
        instructions=payload.instructions,
        default_sets=payload.default_sets,
        default_reps=payload.default_reps,
        default_rest_seconds=payload.default_rest_seconds,
        media_url=payload.media_url,
        thumbnail_url=payload.thumbnail_url,
        is_global=False,
        created_by_user_id=trainer.user_id,
    )
    db.add(ex)
    db.commit()
    db.refresh(ex)
    return ExerciseOut(
        id=ex.id,
        name=ex.name,
        muscle_group=ex.muscle_group,
        equipment=ex.equipment,
        difficulty=ex.difficulty,
        instructions=ex.instructions,
        default_sets=ex.default_sets,
        default_reps=ex.default_reps,
        default_rest_seconds=ex.default_rest_seconds,
        media_url=ex.media_url,
        thumbnail_url=ex.thumbnail_url,
        is_global=ex.is_global,
        created_by_user_id=ex.created_by_user_id,
        is_archived=ex.is_archived,
        can_edit=True,
        created_at=ex.created_at,
    )


@router.put("/exercises/{exercise_id}", response_model=ExerciseOut)
def update_custom_exercise(
    exercise_id: int,
    payload: ExerciseUpdate,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    ex = db.query(Exercise).filter(Exercise.id == exercise_id, Exercise.gym_id == trainer.gym_id).first()
    if not ex:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exercise not found")
    if ex.is_global or ex.created_by_user_id != trainer.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only edit custom exercises created by you",
        )

    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(ex, field, val.strip() if isinstance(val, str) else val)

    db.commit()
    db.refresh(ex)
    return ExerciseOut(
        id=ex.id,
        name=ex.name,
        muscle_group=ex.muscle_group,
        equipment=ex.equipment,
        difficulty=ex.difficulty,
        instructions=ex.instructions,
        default_sets=ex.default_sets,
        default_reps=ex.default_reps,
        default_rest_seconds=ex.default_rest_seconds,
        media_url=ex.media_url,
        thumbnail_url=ex.thumbnail_url,
        is_global=ex.is_global,
        created_by_user_id=ex.created_by_user_id,
        is_archived=ex.is_archived,
        can_edit=True,
        created_at=ex.created_at,
    )


@router.get("/templates")
def list_templates(
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    templates = (
        db.query(WorkoutTemplate)
        .options(joinedload(WorkoutTemplate.exercises).joinedload(WorkoutTemplateExercise.exercise))
        .filter(WorkoutTemplate.trainer_id == trainer.id)
        .order_by(WorkoutTemplate.created_at.desc())
        .all()
    )
    return [
        {
            "id": t.id,
            "title": t.title,
            "description": t.description,
            "target_muscle_group": t.target_muscle_group,
            "created_at": t.created_at,
            "exercises": [
                {
                    "id": te.id,
                    "exercise_id": te.exercise_id,
                    "exercise_name": te.exercise.name if te.exercise else "Archived Exercise",
                    "muscle_group": te.exercise.muscle_group if te.exercise else None,
                    "order_index": te.order_index,
                    "sets": te.sets,
                    "reps": te.reps,
                    "rest_seconds": te.rest_seconds,
                    "instructions": te.instructions,
                }
                for te in t.exercises
            ],
        }
        for t in templates
    ]


@router.post("/templates", status_code=status.HTTP_201_CREATED)
def create_template(
    payload: WorkoutTemplateCreate,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    tpl = WorkoutTemplate(
        gym_id=trainer.gym_id,
        trainer_id=trainer.id,
        title=payload.title.strip(),
        description=payload.description,
        target_muscle_group=payload.target_muscle_group,
    )
    db.add(tpl)
    db.flush()
    for idx, item in enumerate(payload.exercises):
        ex = db.query(Exercise).filter(Exercise.id == item.exercise_id, Exercise.gym_id == trainer.gym_id).first()
        if not ex:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Exercise {item.exercise_id} not found")
        db.add(
            WorkoutTemplateExercise(
                template_id=tpl.id,
                exercise_id=ex.id,
                order_index=item.order_index if item.order_index is not None else idx,
                sets=item.sets,
                reps=item.reps,
                rest_seconds=item.rest_seconds,
                instructions=item.instructions or ex.instructions,
            )
        )
    db.commit()
    return {"id": tpl.id, "title": tpl.title, "message": "Workout template saved"}


@router.delete("/templates/{template_id}")
def delete_template(
    template_id: int,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    tpl = (
        db.query(WorkoutTemplate)
        .filter(WorkoutTemplate.id == template_id, WorkoutTemplate.trainer_id == trainer.id)
        .first()
    )
    if not tpl:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template not found")
    db.delete(tpl)
    db.commit()
    return {"message": "Template deleted"}


@router.post("/workouts", status_code=status.HTTP_201_CREATED)
def trainer_assign_workout(
    payload: DailyWorkoutAssignRequest,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    workout = assign_daily_workout(db, trainer, payload)
    return serialize_workout(workout)


@router.get("/workouts")
def trainer_list_workouts(
    member_id: int | None = Query(default=None),
    status_filter: str | None = Query(default=None),
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    query = (
        db.query(DailyWorkout)
        .options(
            joinedload(DailyWorkout.member).joinedload(MemberProfile.user),
            joinedload(DailyWorkout.trainer).joinedload(TrainerProfile.user),
            joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets),
        )
        .filter(DailyWorkout.trainer_id == trainer.id)
    )
    if member_id:
        query = query.filter(DailyWorkout.member_id == member_id)
    if status_filter:
        query = query.filter(DailyWorkout.status == status_filter)
    workouts = query.order_by(DailyWorkout.workout_date.desc()).limit(60).all()
    return [serialize_workout(w, db) for w in workouts]


@router.get("/verifications")
def trainer_list_verifications(
    status_filter: str | None = Query(default=None),
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    query = (
        db.query(DailyWorkout)
        .options(
            joinedload(DailyWorkout.member).joinedload(MemberProfile.user),
            joinedload(DailyWorkout.trainer).joinedload(TrainerProfile.user),
            joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets),
        )
        .filter(DailyWorkout.trainer_id == trainer.id, DailyWorkout.is_rest_day.is_(False))
    )
    if status_filter:
        query = query.filter(DailyWorkout.status == status_filter)
    else:
        query = query.filter(
            DailyWorkout.status.in_(
                [
                    WorkoutStatus.PENDING_VERIFICATION.value,
                    WorkoutStatus.CORRECTION_NEEDED.value,
                    WorkoutStatus.VERIFIED.value,
                ]
            )
        )
    workouts = query.order_by(DailyWorkout.updated_at.desc()).limit(50).all()
    return [serialize_workout(w, db) for w in workouts]


@router.post("/verifications/{workout_id}/review")
def trainer_review_verification(
    workout_id: int,
    payload: WorkoutReviewRequest,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    return review_workout_verification(db, trainer, workout_id, payload)


@router.get("/clients/{member_id}/measurements")
def trainer_list_client_measurements(
    member_id: int,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    _get_accepted_client(db, trainer, member_id)
    rows = (
        db.query(FitnessMeasurement)
        .filter(FitnessMeasurement.member_id == member_id)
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
            "photo_url": r.photo_url if r.photo_consent else None,
            "photo_consent": r.photo_consent,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@router.post("/clients/{member_id}/measurements", status_code=status.HTTP_201_CREATED)
def trainer_add_client_measurement(
    member_id: int,
    payload: MeasurementCreateRequest,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    member = _get_accepted_client(db, trainer, member_id)
    tz = get_gym_timezone(db, trainer.gym_id)
    m = FitnessMeasurement(
        gym_id=trainer.gym_id,
        member_id=member.id,
        recorded_by_user_id=trainer.user_id,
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
    return {"id": m.id, "recorded_date": m.recorded_date, "message": "Measurement recorded"}


@router.get("/clients/{member_id}/notes")
def trainer_list_session_notes(
    member_id: int,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    _get_accepted_client(db, trainer, member_id)
    notes = (
        db.query(TrainerSessionNote)
        .filter(TrainerSessionNote.trainer_id == trainer.id, TrainerSessionNote.member_id == member_id)
        .order_by(TrainerSessionNote.is_pinned.desc(), TrainerSessionNote.created_at.desc())
        .all()
    )
    return [
        {
            "id": n.id,
            "daily_workout_id": n.daily_workout_id,
            "note": n.note,
            "is_pinned": n.is_pinned,
            "created_at": n.created_at,
        }
        for n in notes
    ]


@router.post("/clients/{member_id}/notes", status_code=status.HTTP_201_CREATED)
def trainer_create_session_note(
    member_id: int,
    payload: TrainerNoteCreateRequest,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    _get_accepted_client(db, trainer, member_id)
    n = TrainerSessionNote(
        gym_id=trainer.gym_id,
        trainer_id=trainer.id,
        member_id=member_id,
        daily_workout_id=payload.daily_workout_id,
        note=payload.note.strip(),
        is_pinned=payload.is_pinned,
    )
    db.add(n)
    db.commit()
    db.refresh(n)
    return {"id": n.id, "note": n.note, "is_pinned": n.is_pinned, "created_at": n.created_at}


@router.get("/diet-plans")
def trainer_list_diet_plans(
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    accepted_ids = [
        row[0]
        for row in db.query(TrainerClient.member_id)
        .filter(
            TrainerClient.trainer_id == trainer.id,
            TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
        )
        .all()
    ]
    if not accepted_ids:
        return []
    plans = (
        db.query(AIFitnessPlan)
        .options(
            joinedload(AIFitnessPlan.member).joinedload(MemberProfile.user),
            joinedload(AIFitnessPlan.trainer).joinedload(TrainerProfile.user),
        )
        .filter(AIFitnessPlan.member_id.in_(accepted_ids))
        .order_by(AIFitnessPlan.created_at.desc())
        .all()
    )
    return [serialize_fitmind_plan(p) for p in plans]


@router.post("/diet-plans", status_code=status.HTTP_201_CREATED)
def trainer_create_diet_plan(
    payload: DietPlanCreateRequest,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    member = _get_accepted_client(db, trainer, payload.member_id)
    latest_ver = (
        db.query(func.max(AIFitnessPlan.version))
        .filter(AIFitnessPlan.member_id == member.id)
        .scalar()
        or 0
    )
    (
        db.query(AIFitnessPlan)
        .filter(AIFitnessPlan.member_id == member.id, AIFitnessPlan.status == AIPlanStatus.ACTIVE.value)
        .update({"status": AIPlanStatus.SUPERSEDED.value})
    )
    diet_payload = {
        "diet_preference": payload.diet_preference,
        "budget": "Moderate",
        "allergies_noted": "None",
        "daily_calories": payload.daily_calorie_target,
        "protein_target_g": payload.protein_target_g,
        "meals": [m.model_dump() for m in payload.meals],
        "disclaimer": DIET_DISCLAIMER,
    }
    plan = AIFitnessPlan(
        gym_id=trainer.gym_id,
        member_id=member.id,
        trainer_id=trainer.id,
        version=latest_ver + 1,
        status=AIPlanStatus.ACTIVE.value,
        title=payload.title.strip(),
        goal_summary=payload.goal_summary or f"Coach-assigned nutrition plan ({payload.diet_preference})",
        daily_calorie_target=payload.daily_calorie_target,
        protein_target_g=payload.protein_target_g,
        carbs_target_g=payload.carbs_target_g,
        fats_target_g=payload.fats_target_g,
        workout_split_json=json.dumps([]),
        diet_plan_json=json.dumps(diet_payload),
        daily_routine_json=json.dumps(
            {
                "preferred_workout_time": "Morning",
                "target_sleep_hours": 7.5,
                "hydration_liters": 3.0,
                "daily_steps_target": 8000,
            }
        ),
        progress_milestones_json=json.dumps([]),
        trainer_notes=payload.notes,
        trainer_reviewed_at=utc_now(),
        member_accepted_at=utc_now(),
    )
    db.add(plan)
    create_notification(
        db=db,
        user_id=member.user_id,
        title="New Diet Plan Assigned",
        message=f"Coach {trainer.user.full_name} assigned '{plan.title}' ({payload.daily_calorie_target} kcal).",
        category="workout",
        link="/member/fitmind",
        gym_id=trainer.gym_id,
    )
    db.commit()
    loaded = (
        db.query(AIFitnessPlan)
        .options(
            joinedload(AIFitnessPlan.member).joinedload(MemberProfile.user),
            joinedload(AIFitnessPlan.trainer).joinedload(TrainerProfile.user),
        )
        .filter(AIFitnessPlan.id == plan.id)
        .first()
    )
    return serialize_fitmind_plan(loaded)
