from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.core.constants import AttendanceStatus, VerificationAction, WorkoutStatus
from app.models.profiles import MemberProfile, TrainerProfile
from app.models.verification import ExerciseVerification, WorkoutVerification
from app.models.workout import DailyWorkout, WorkoutExercise
from app.schemas.verification import WorkoutReviewRequest
from app.services.attendance_service import calculate_streaks, mark_attendance_from_workout
from app.services.notification_service import create_notification
from app.utils.time import utc_now


def review_workout_verification(
    db: Session,
    trainer: TrainerProfile,
    workout_id: int,
    payload: WorkoutReviewRequest,
) -> dict:
    workout = (
        db.query(DailyWorkout)
        .options(
            joinedload(DailyWorkout.member).joinedload(MemberProfile.user),
            joinedload(DailyWorkout.trainer).joinedload(TrainerProfile.user),
            joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets),
        )
        .filter(DailyWorkout.id == workout_id, DailyWorkout.trainer_id == trainer.id)
        .first()
    )
    if not workout:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workout not found for this trainer")

    if workout.is_rest_day:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Rest day does not require verification")

    if workout.status not in {
        WorkoutStatus.PENDING_VERIFICATION.value,
        WorkoutStatus.CORRECTION_NEEDED.value,
        WorkoutStatus.IN_PROGRESS.value,
    }:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Workout status '{workout.status}' cannot be reviewed",
        )

    verification = (
        db.query(WorkoutVerification)
        .filter(WorkoutVerification.daily_workout_id == workout.id)
        .first()
    )
    if not verification:
        verification = WorkoutVerification(
            gym_id=workout.gym_id,
            daily_workout_id=workout.id,
            member_id=workout.member_id,
            trainer_id=trainer.id,
            status="pending_verification",
        )
        db.add(verification)
        db.flush()

    # Clear old exercise verifications on re-review
    db.query(ExerciseVerification).filter(
        ExerciseVerification.workout_verification_id == verification.id
    ).delete()

    valid_ex_ids = {ex.id for ex in workout.exercises}
    has_blocking_issue = False
    now = utc_now()

    review_by_ex_id = {item.workout_exercise_id: item for item in payload.exercises}
    for ex in workout.exercises:
        review = review_by_ex_id.get(ex.id)
        action = review.action if review else VerificationAction.CONFIRM.value
        comment = review.comment if review else None
        if action in {VerificationAction.REQUEST_CORRECTION.value, VerificationAction.MARK_INCOMPLETE.value}:
            has_blocking_issue = True
            if action == VerificationAction.MARK_INCOMPLETE.value:
                ex.is_completed = False
        db.add(
            ExerciseVerification(
                workout_verification_id=verification.id,
                workout_exercise_id=ex.id,
                action=action,
                comment=comment,
                reviewed_at=now,
            )
        )

    for item in payload.exercises:
        if item.workout_exercise_id not in valid_ex_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Exercise {item.workout_exercise_id} does not belong to workout {workout.id}",
            )

    if payload.approve_mission and has_blocking_issue:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot approve mission while an exercise is marked incomplete or needs correction",
        )

    verification.trainer_feedback = payload.trainer_feedback
    verification.reviewed_at = now
    member = workout.member

    if payload.approve_mission:
        verification.status = "approved"
        workout.status = WorkoutStatus.VERIFIED.value
        workout.verification_status = "verified"
        workout.verified_at = now
        workout.completed_at = now

        mark_attendance_from_workout(
            db, member, workout, AttendanceStatus.PRESENT, notes="Trainer verified workout completion"
        )
        streaks = calculate_streaks(db, member)

        create_notification(
            db=db,
            user_id=member.user_id,
            title="Workout Verified!",
            message=f"Trainer {trainer.user.full_name} verified '{workout.title}'. Attendance marked Present!",
            category="verification",
            link="/member/attendance",
            gym_id=workout.gym_id,
        )
        db.commit()
        db.refresh(workout)
        return {
            "message": "Workout mission approved and attendance marked Present",
            "status": workout.status,
            "streaks": streaks,
            "workout_id": workout.id,
        }
    else:
        verification.status = "correction_needed"
        workout.status = WorkoutStatus.CORRECTION_NEEDED.value
        workout.verification_status = "correction_needed"

        create_notification(
            db=db,
            user_id=member.user_id,
            title="Workout Correction Requested",
            message=f"Trainer {trainer.user.full_name} reviewed '{workout.title}': {payload.trainer_feedback or 'Please review exercise feedback.'}",
            category="verification",
            link="/member/today-workout",
            gym_id=workout.gym_id,
        )
        db.commit()
        db.refresh(workout)
        return {
            "message": "Feedback sent to member for correction",
            "status": workout.status,
            "streaks": None,
            "workout_id": workout.id,
        }
