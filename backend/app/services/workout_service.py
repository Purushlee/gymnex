from decimal import Decimal
from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.core.constants import AttendanceStatus, TrainerClientStatus, WorkoutStatus
from app.models.profiles import MemberProfile, TrainerClient, TrainerProfile
from app.models.verification import ExerciseVerification, WorkoutVerification
from app.models.workout import DailyWorkout, Exercise, WorkoutExercise, WorkoutSet
from app.schemas.trainer import DailyWorkoutAssignRequest
from app.services.attendance_service import (
    calculate_streaks,
    get_gym_timezone,
    mark_attendance_from_workout,
)
from app.services.notification_service import create_notification
from app.utils.time import gym_today, utc_now


def assign_daily_workout(
    db: Session,
    trainer: TrainerProfile,
    payload: DailyWorkoutAssignRequest,
) -> DailyWorkout:
    connection = (
        db.query(TrainerClient)
        .filter(
            TrainerClient.trainer_id == trainer.id,
            TrainerClient.member_id == payload.member_id,
            TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
        )
        .first()
    )
    if not connection:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only assign workouts to clients with an accepted connection",
        )

    member = db.query(MemberProfile).filter(MemberProfile.id == payload.member_id).first()
    if not member or member.gym_id != trainer.gym_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")

    if not payload.is_rest_day and len(payload.exercises) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add at least one exercise or mark the day as a Rest Day",
        )

    existing = (
        db.query(DailyWorkout)
        .filter(
            DailyWorkout.member_id == member.id,
            DailyWorkout.workout_date == payload.workout_date,
        )
        .first()
    )
    if existing:
        if existing.status in {WorkoutStatus.COMPLETED.value, WorkoutStatus.VERIFIED.value}:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This member already has a verified/completed workout on the selected date",
            )
        db.delete(existing)
        db.flush()

    workout = DailyWorkout(
        gym_id=trainer.gym_id,
        member_id=member.id,
        trainer_id=trainer.id,
        workout_date=payload.workout_date,
        title=payload.title.strip(),
        notes=payload.notes,
        is_rest_day=payload.is_rest_day,
        status=WorkoutStatus.VERIFIED.value if payload.is_rest_day else WorkoutStatus.ASSIGNED.value,
        verification_status="verified" if payload.is_rest_day else "not_submitted",
        completed_at=utc_now() if payload.is_rest_day else None,
        verified_at=utc_now() if payload.is_rest_day else None,
    )
    db.add(workout)
    db.flush()

    if not payload.is_rest_day:
        exercise_ids = [item.exercise_id for item in payload.exercises]
        exercise_map = {
            ex.id: ex
            for ex in db.query(Exercise)
            .filter(
                Exercise.id.in_(exercise_ids),
                Exercise.gym_id == trainer.gym_id,
                Exercise.is_archived.is_(False),
            )
            .all()
        }

        for idx, item in enumerate(payload.exercises):
            source = exercise_map.get(item.exercise_id)
            if not source:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Exercise ID {item.exercise_id} not found or archived",
                )
            we = WorkoutExercise(
                daily_workout_id=workout.id,
                exercise_id=source.id,
                exercise_name_snapshot=source.name,
                muscle_group_snapshot=source.muscle_group,
                equipment_snapshot=source.equipment,
                difficulty_snapshot=source.difficulty,
                instructions_snapshot=item.notes or source.instructions,
                media_url_snapshot=source.media_url,
                thumbnail_url_snapshot=source.thumbnail_url,
                order_index=item.order_index if item.order_index is not None else idx,
                target_sets=item.target_sets,
                target_reps=item.target_reps,
                rest_seconds=item.rest_seconds,
                notes=item.notes,
                is_completed=False,
            )
            db.add(we)
            db.flush()

            for set_num in range(1, item.target_sets + 1):
                db.add(
                    WorkoutSet(
                        workout_exercise_id=we.id,
                        set_number=set_num,
                        target_reps=item.target_reps,
                        is_completed=False,
                    )
                )
    else:
        tz = get_gym_timezone(db, member.gym_id)
        if payload.workout_date <= gym_today(tz):
            mark_attendance_from_workout(db, member, workout, AttendanceStatus.REST_DAY, notes="Planned rest day")

    create_notification(
        db=db,
        user_id=member.user_id,
        title="Rest Day Scheduled" if payload.is_rest_day else f"Workout Assigned: {workout.title}",
        message=f"Trainer {trainer.user.full_name} scheduled '{workout.title}' for {payload.workout_date.isoformat()}.",
        category="workout",
        link="/member/today-workout",
        gym_id=trainer.gym_id,
    )

    db.commit()
    return (
        db.query(DailyWorkout)
        .options(joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets))
        .filter(DailyWorkout.id == workout.id)
        .first()
    )


def toggle_workout_set(
    db: Session,
    member: MemberProfile,
    workout_id: int,
    set_id: int,
    completed: bool,
    actual_reps: int | None = None,
    weight_kg: Decimal | None = None,
) -> DailyWorkout:
    workout = (
        db.query(DailyWorkout)
        .options(joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets))
        .filter(
            DailyWorkout.id == workout_id,
            DailyWorkout.member_id == member.id,
        )
        .first()
    )
    if not workout:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workout not found")
    if workout.is_rest_day:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot complete sets on a rest day")
    if workout.status in {WorkoutStatus.COMPLETED.value, WorkoutStatus.VERIFIED.value}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Workout is already verified")

    target_set: WorkoutSet | None = None
    target_exercise: WorkoutExercise | None = None
    for ex in workout.exercises:
        for s in ex.sets:
            if s.id == set_id:
                target_set = s
                target_exercise = ex
                break
        if target_set:
            break

    if not target_set or not target_exercise:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workout set not found")

    target_set.is_completed = completed
    target_set.completed_at = utc_now() if completed else None
    if actual_reps is not None:
        target_set.actual_reps = actual_reps
    elif completed and target_set.actual_reps is None:
        target_set.actual_reps = target_set.target_reps
    if weight_kg is not None:
        target_set.weight_kg = weight_kg

    target_exercise.is_completed = all(s.is_completed for s in target_exercise.sets)
    any_set_done = any(s.is_completed for ex in workout.exercises for s in ex.sets)
    if workout.status != WorkoutStatus.CORRECTION_NEEDED.value:
        workout.status = WorkoutStatus.IN_PROGRESS.value if any_set_done else WorkoutStatus.ASSIGNED.value

    db.commit()
    return (
        db.query(DailyWorkout)
        .options(joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets))
        .filter(DailyWorkout.id == workout.id)
        .first()
    )


def finish_member_workout(
    db: Session,
    member: MemberProfile,
    workout_id: int,
    member_notes: str | None = None,
) -> dict:
    workout = (
        db.query(DailyWorkout)
        .options(joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets))
        .filter(
            DailyWorkout.id == workout_id,
            DailyWorkout.member_id == member.id,
        )
        .first()
    )
    if not workout:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workout not found")
    if workout.is_rest_day:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Rest day does not require submission")

    if workout.status in {WorkoutStatus.VERIFIED.value, WorkoutStatus.COMPLETED.value}:
        streaks = calculate_streaks(db, member)
        db.commit()
        return {"workout": workout, "attendance_status": AttendanceStatus.PRESENT.value, "streaks": streaks}

    incomplete_exercises = []
    for ex in workout.exercises:
        ex.is_completed = all(s.is_completed for s in ex.sets)
        if not ex.is_completed:
            incomplete_exercises.append(ex.exercise_name_snapshot)

    if incomplete_exercises:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"All sets must be completed before submitting for verification. Incomplete: {', '.join(incomplete_exercises)}",
        )

    now = utc_now()
    workout.status = WorkoutStatus.PENDING_VERIFICATION.value
    workout.verification_status = "pending_verification"
    workout.self_reported_completed_at = now

    verification = (
        db.query(WorkoutVerification)
        .filter(WorkoutVerification.daily_workout_id == workout.id)
        .first()
    )
    if verification:
        verification.status = "pending_verification"
        verification.member_notes = member_notes
        verification.submitted_at = now
    else:
        verification = WorkoutVerification(
            gym_id=workout.gym_id,
            daily_workout_id=workout.id,
            member_id=member.id,
            trainer_id=workout.trainer_id,
            status="pending_verification",
            member_notes=member_notes,
            submitted_at=now,
        )
        db.add(verification)

    mark_attendance_from_workout(
        db, member, workout, AttendanceStatus.PENDING_VERIFICATION, notes="Self-reported completion; awaiting trainer verification"
    )
    streaks = calculate_streaks(db, member)

    trainer = db.query(TrainerProfile).filter(TrainerProfile.id == workout.trainer_id).first()
    if trainer:
        create_notification(
            db=db,
            user_id=trainer.user_id,
            title="Workout Submitted for Verification",
            message=f"{member.user.full_name} completed '{workout.title}' ({workout.workout_date.isoformat()}) and requested verification.",
            category="verification",
            link="/trainer/verifications",
            gym_id=member.gym_id,
        )

    db.commit()
    db.refresh(workout)
    return {
        "workout": workout,
        "attendance_status": AttendanceStatus.PENDING_VERIFICATION.value,
        "streaks": streaks,
    }


def serialize_workout(workout: DailyWorkout, db: Session | None = None) -> dict:
    total_sets = sum(len(ex.sets) for ex in workout.exercises)
    completed_sets = sum(1 for ex in workout.exercises for s in ex.sets if s.is_completed)
    completed_exercises = sum(1 for ex in workout.exercises if ex.is_completed)
    completion_pct = (
        round((completed_sets / total_sets) * 100, 1)
        if total_sets > 0
        else (100.0 if workout.is_rest_day else 0.0)
    )

    verification_info = None
    ex_verif_map: dict[int, ExerciseVerification] = {}
    if db is not None:
        wv = (
            db.query(WorkoutVerification)
            .options(joinedload(WorkoutVerification.exercise_verifications))
            .filter(WorkoutVerification.daily_workout_id == workout.id)
            .first()
        )
        if wv:
            verification_info = {
                "id": wv.id,
                "status": wv.status,
                "member_notes": wv.member_notes,
                "trainer_feedback": wv.trainer_feedback,
                "submitted_at": wv.submitted_at,
                "reviewed_at": wv.reviewed_at,
            }
            ex_verif_map = {ev.workout_exercise_id: ev for ev in wv.exercise_verifications}

    return {
        "id": workout.id,
        "member_id": workout.member_id,
        "trainer_id": workout.trainer_id,
        "trainer_name": workout.trainer.user.full_name if workout.trainer and workout.trainer.user else None,
        "member_name": workout.member.user.full_name if workout.member and workout.member.user else None,
        "workout_date": workout.workout_date,
        "title": workout.title,
        "notes": workout.notes,
        "is_rest_day": workout.is_rest_day,
        "status": workout.status,
        "verification_status": workout.verification_status,
        "self_reported_completed_at": workout.self_reported_completed_at,
        "verified_at": workout.verified_at,
        "completed_at": workout.completed_at,
        "total_exercises": len(workout.exercises),
        "completed_exercises": completed_exercises,
        "total_sets": total_sets,
        "completed_sets": completed_sets,
        "completion_percentage": completion_pct,
        "verification": verification_info,
        "exercises": [
            {
                "id": ex.id,
                "exercise_id": ex.exercise_id,
                "name": ex.exercise_name_snapshot,
                "muscle_group": ex.muscle_group_snapshot,
                "equipment": ex.equipment_snapshot,
                "difficulty": ex.difficulty_snapshot,
                "instructions": ex.instructions_snapshot,
                "media_url": ex.media_url_snapshot,
                "thumbnail_url": ex.thumbnail_url_snapshot,
                "order_index": ex.order_index,
                "target_sets": ex.target_sets,
                "target_reps": ex.target_reps,
                "rest_seconds": ex.rest_seconds,
                "notes": ex.notes,
                "is_completed": ex.is_completed,
                "verification_action": ex_verif_map[ex.id].action if ex.id in ex_verif_map else None,
                "verification_comment": ex_verif_map[ex.id].comment if ex.id in ex_verif_map else None,
                "sets": [
                    {
                        "id": s.id,
                        "set_number": s.set_number,
                        "target_reps": s.target_reps,
                        "actual_reps": s.actual_reps,
                        "weight_kg": float(s.weight_kg) if s.weight_kg is not None else None,
                        "is_completed": s.is_completed,
                        "completed_at": s.completed_at,
                    }
                    for s in ex.sets
                ],
            }
            for ex in workout.exercises
        ],
    }
