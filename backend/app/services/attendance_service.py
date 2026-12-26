from datetime import date, timedelta
from sqlalchemy.orm import Session

from app.core.constants import AttendanceStatus, WorkoutStatus
from app.models.attendance import AttendanceLog
from app.models.profiles import MemberProfile
from app.models.user import GymSettings
from app.models.workout import DailyWorkout
from app.services.reward_service import evaluate_streak_rewards
from app.utils.time import gym_today


def get_gym_timezone(db: Session, gym_id: int) -> str:
    settings = db.query(GymSettings).filter(GymSettings.id == gym_id).first()
    return settings.timezone if settings and settings.timezone else "Asia/Kolkata"


def sync_member_past_attendance(db: Session, member: MemberProfile, today: date | None = None) -> None:
    tz = get_gym_timezone(db, member.gym_id)
    today_date = today or gym_today(tz)

    # Only finalize workouts strictly before today (never mark today or future as Leave)
    past_workouts = (
        db.query(DailyWorkout)
        .filter(
            DailyWorkout.member_id == member.id,
            DailyWorkout.workout_date < today_date,
        )
        .all()
    )
    if not past_workouts:
        return

    existing_logs = {
        log.attendance_date: log
        for log in db.query(AttendanceLog)
        .filter(
            AttendanceLog.member_id == member.id,
            AttendanceLog.attendance_date < today_date,
        )
        .all()
    }

    changed = False
    for workout in past_workouts:
        if workout.is_rest_day:
            target_status = AttendanceStatus.REST_DAY.value
        elif workout.status in {WorkoutStatus.VERIFIED.value, WorkoutStatus.COMPLETED.value}:
            target_status = AttendanceStatus.PRESENT.value
        elif workout.status == WorkoutStatus.PENDING_VERIFICATION.value:
            target_status = AttendanceStatus.PENDING_VERIFICATION.value
        else:
            target_status = AttendanceStatus.LEAVE.value

        existing = existing_logs.get(workout.workout_date)
        if not existing:
            db.add(
                AttendanceLog(
                    gym_id=member.gym_id,
                    member_id=member.id,
                    attendance_date=workout.workout_date,
                    status=target_status,
                    daily_workout_id=workout.id,
                )
            )
            changed = True
        elif existing.status != target_status and existing.status != AttendanceStatus.PRESENT.value:
            existing.status = target_status
            existing.daily_workout_id = workout.id
            changed = True

    if changed:
        db.flush()


def mark_attendance_from_workout(
    db: Session,
    member: MemberProfile,
    workout: DailyWorkout,
    status_value: AttendanceStatus,
    notes: str | None = None,
) -> AttendanceLog:
    tz = get_gym_timezone(db, member.gym_id)
    today_date = gym_today(tz)

    if status_value == AttendanceStatus.LEAVE and workout.workout_date >= today_date:
        raise ValueError("Cannot mark Leave before the workout date ends")

    existing = (
        db.query(AttendanceLog)
        .filter(
            AttendanceLog.member_id == member.id,
            AttendanceLog.attendance_date == workout.workout_date,
        )
        .first()
    )
    if existing:
        existing.status = status_value.value
        existing.daily_workout_id = workout.id
        if notes is not None:
            existing.notes = notes
        db.flush()
        return existing

    log = AttendanceLog(
        gym_id=member.gym_id,
        member_id=member.id,
        attendance_date=workout.workout_date,
        status=status_value.value,
        daily_workout_id=workout.id,
        notes=notes,
    )
    db.add(log)
    db.flush()
    return log


def calculate_streaks(db: Session, member: MemberProfile, today: date | None = None) -> dict:
    tz = get_gym_timezone(db, member.gym_id)
    today_date = today or gym_today(tz)

    sync_member_past_attendance(db, member, today=today_date)

    logs = (
        db.query(AttendanceLog)
        .filter(
            AttendanceLog.member_id == member.id,
            AttendanceLog.attendance_date <= today_date,
        )
        .order_by(AttendanceLog.attendance_date.asc())
        .all()
    )
    log_by_date = {log.attendance_date: log.status for log in logs}

    # Current streak: walk backwards from today if today is logged (present/rest_day),
    # otherwise start from yesterday so today's pending/unverified workout doesn't break yesterday's streak.
    current_streak = 0
    if log_by_date:
        cursor = today_date
        today_status = log_by_date.get(today_date)
        if today_status in (None, AttendanceStatus.PENDING_VERIFICATION.value, AttendanceStatus.CHECKED_IN.value):
            cursor = today_date - timedelta(days=1)

        earliest_date = logs[0].attendance_date
        while cursor >= earliest_date:
            day_status = log_by_date.get(cursor)
            if day_status == AttendanceStatus.PRESENT.value:
                current_streak += 1
            elif day_status == AttendanceStatus.REST_DAY.value:
                # Rest day preserves streak without incrementing
                pass
            else:
                # Leave or unscheduled gap breaks the active streak
                break
            cursor -= timedelta(days=1)

    # Longest streak across full history
    longest_streak = 0
    running = 0
    if logs:
        cursor = logs[0].attendance_date
        while cursor <= today_date:
            day_status = log_by_date.get(cursor)
            if day_status == AttendanceStatus.PRESENT.value:
                running += 1
                if running > longest_streak:
                    longest_streak = running
            elif day_status == AttendanceStatus.REST_DAY.value:
                pass
            elif cursor < today_date:
                running = 0
            cursor += timedelta(days=1)

    total_present = sum(1 for log in logs if log.status == AttendanceStatus.PRESENT.value)
    total_leave = sum(1 for log in logs if log.status == AttendanceStatus.LEAVE.value)
    total_rest_days = sum(1 for log in logs if log.status == AttendanceStatus.REST_DAY.value)
    denom = total_present + total_leave
    attendance_percentage = round((total_present / denom) * 100, 1) if denom > 0 else 0.0

    evaluate_streak_rewards(db, member, current_streak)

    return {
        "current_streak": current_streak,
        "longest_streak": max(longest_streak, current_streak),
        "total_present": total_present,
        "total_leave": total_leave,
        "total_rest_days": total_rest_days,
        "attendance_percentage": attendance_percentage,
    }
