from datetime import date, datetime
from decimal import Decimal
from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.utils.time import utc_now


class FitnessAssessment(Base):
    __tablename__ = "fitness_assessments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    gym_id: Mapped[int] = mapped_column(Integer, nullable=False, default=1, index=True)
    member_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("member_profiles.id"), unique=True, nullable=False, index=True
    )
    is_completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # Personal & Body
    age: Mapped[int | None] = mapped_column(Integer, nullable=True)
    gender: Mapped[str | None] = mapped_column(String(30), nullable=True)
    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)
    height_cm: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    weight_kg: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    waist_cm: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    chest_cm: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    hips_cm: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)

    # Goal & Experience
    primary_goal: Mapped[str] = mapped_column(String(80), default="General Fitness", nullable=False)
    experience_level: Mapped[str] = mapped_column(String(40), default="Beginner", nullable=False)

    # Lifestyle & Food
    sleep_hours: Mapped[Decimal | None] = mapped_column(Numeric(4, 1), nullable=True)
    daily_activity_level: Mapped[str | None] = mapped_column(String(40), nullable=True)
    work_routine: Mapped[str | None] = mapped_column(String(120), nullable=True)
    diet_preference: Mapped[str] = mapped_column(String(40), default="Vegetarian", nullable=False)
    allergies: Mapped[str | None] = mapped_column(Text, nullable=True)
    food_preferences: Mapped[str | None] = mapped_column(Text, nullable=True)
    food_budget: Mapped[str | None] = mapped_column(String(40), nullable=True)

    # Workout Availability & Limitations
    preferred_workout_time: Mapped[str | None] = mapped_column(String(40), nullable=True)
    days_per_week: Mapped[int] = mapped_column(Integer, default=4, nullable=False)
    session_duration_minutes: Mapped[int] = mapped_column(Integer, default=45, nullable=False)
    injuries_or_limitations: Mapped[str | None] = mapped_column(Text, nullable=True)
    medical_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    progress_photo_consent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    member = relationship("MemberProfile")


class AIFitnessPlan(Base):
    __tablename__ = "ai_fitness_plans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    gym_id: Mapped[int] = mapped_column(Integer, nullable=False, default=1, index=True)
    member_id: Mapped[int] = mapped_column(Integer, ForeignKey("member_profiles.id"), nullable=False, index=True)
    trainer_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("trainer_profiles.id"), nullable=True, index=True)
    assessment_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("fitness_assessments.id"), nullable=True
    )
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    status: Mapped[str] = mapped_column(
        String(40), default="draft_trainer_review", nullable=False, index=True
    )

    title: Mapped[str] = mapped_column(String(160), nullable=False)
    goal_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    daily_calorie_target: Mapped[int] = mapped_column(Integer, default=2000, nullable=False)
    protein_target_g: Mapped[int] = mapped_column(Integer, default=120, nullable=False)
    carbs_target_g: Mapped[int] = mapped_column(Integer, default=220, nullable=False)
    fats_target_g: Mapped[int] = mapped_column(Integer, default=65, nullable=False)

    workout_split_json: Mapped[str] = mapped_column(Text, nullable=False)
    diet_plan_json: Mapped[str] = mapped_column(Text, nullable=False)
    daily_routine_json: Mapped[str] = mapped_column(Text, nullable=False)
    progress_milestones_json: Mapped[str] = mapped_column(Text, nullable=False)
    ai_reasoning: Mapped[str | None] = mapped_column(Text, nullable=True)

    trainer_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    trainer_reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    member_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    member = relationship("MemberProfile")
    trainer = relationship("TrainerProfile")
    reviews = relationship("AIPlanReview", back_populates="plan", cascade="all, delete-orphan")


class AIPlanReview(Base):
    __tablename__ = "ai_plan_reviews"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    plan_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("ai_fitness_plans.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reviewer_user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False)
    reviewer_role: Mapped[str] = mapped_column(String(20), nullable=False)
    decision: Mapped[str] = mapped_column(String(40), nullable=False)
    comments: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    plan = relationship("AIFitnessPlan", back_populates="reviews")


class FitnessProgressReport(Base):
    __tablename__ = "fitness_progress_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    gym_id: Mapped[int] = mapped_column(Integer, nullable=False, default=1, index=True)
    member_id: Mapped[int] = mapped_column(Integer, ForeignKey("member_profiles.id"), nullable=False, index=True)
    trainer_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("trainer_profiles.id"), nullable=True)
    report_date: Mapped[date] = mapped_column(Date, nullable=False)
    status_label: Mapped[str] = mapped_column(String(50), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    recommended_changes: Mapped[str] = mapped_column(Text, nullable=False)
    trainer_acknowledged: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
