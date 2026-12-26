from datetime import date, datetime
from decimal import Decimal
from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.utils.time import utc_now


class WorkoutVerification(Base):
    __tablename__ = "workout_verifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    gym_id: Mapped[int] = mapped_column(Integer, nullable=False, default=1, index=True)
    daily_workout_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("daily_workouts.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )
    member_id: Mapped[int] = mapped_column(Integer, ForeignKey("member_profiles.id"), nullable=False, index=True)
    trainer_id: Mapped[int] = mapped_column(Integer, ForeignKey("trainer_profiles.id"), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(30), default="pending_verification", nullable=False, index=True)
    member_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    trainer_feedback: Mapped[str | None] = mapped_column(Text, nullable=True)
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    daily_workout = relationship("DailyWorkout")
    member = relationship("MemberProfile")
    trainer = relationship("TrainerProfile")
    exercise_verifications = relationship(
        "ExerciseVerification",
        back_populates="workout_verification",
        cascade="all, delete-orphan",
    )


class ExerciseVerification(Base):
    __tablename__ = "exercise_verifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    workout_verification_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("workout_verifications.id", ondelete="CASCADE"), nullable=False, index=True
    )
    workout_exercise_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("workout_exercises.id", ondelete="CASCADE"), nullable=False, index=True
    )
    action: Mapped[str] = mapped_column(String(30), nullable=False)
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    workout_verification = relationship("WorkoutVerification", back_populates="exercise_verifications")
    workout_exercise = relationship("WorkoutExercise")


class FitnessMeasurement(Base):
    __tablename__ = "fitness_measurements"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    gym_id: Mapped[int] = mapped_column(Integer, nullable=False, default=1, index=True)
    member_id: Mapped[int] = mapped_column(Integer, ForeignKey("member_profiles.id"), nullable=False, index=True)
    recorded_by_user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False)
    recorded_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    weight_kg: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    waist_cm: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    chest_cm: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    hips_cm: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    arms_cm: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    body_fat_pct: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    photo_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    photo_consent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    member = relationship("MemberProfile")


class TrainerSessionNote(Base):
    __tablename__ = "trainer_session_notes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    gym_id: Mapped[int] = mapped_column(Integer, nullable=False, default=1, index=True)
    trainer_id: Mapped[int] = mapped_column(Integer, ForeignKey("trainer_profiles.id"), nullable=False, index=True)
    member_id: Mapped[int] = mapped_column(Integer, ForeignKey("member_profiles.id"), nullable=False, index=True)
    daily_workout_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("daily_workouts.id"), nullable=True)
    note: Mapped[str] = mapped_column(Text, nullable=False)
    is_pinned: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
