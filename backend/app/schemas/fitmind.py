from datetime import date
from decimal import Decimal
from typing import Any
from pydantic import BaseModel, Field


class OnboardingAssessmentRequest(BaseModel):
    age: int = Field(ge=13, le=95)
    gender: str = Field(min_length=1, max_length=30)
    date_of_birth: date | None = None
    height_cm: Decimal = Field(gt=80, le=260)
    weight_kg: Decimal = Field(gt=25, le=350)
    waist_cm: Decimal | None = Field(default=None, gt=30, le=250)
    chest_cm: Decimal | None = Field(default=None, gt=40, le=250)
    hips_cm: Decimal | None = Field(default=None, gt=40, le=250)

    primary_goal: str = Field(pattern="^(Muscle Gain|Fat Loss|Strength|General Fitness)$")
    experience_level: str = Field(pattern="^(Beginner|Intermediate|Advanced)$")

    sleep_hours: Decimal = Field(default=Decimal("7.0"), ge=3, le=14)
    daily_activity_level: str = Field(default="Moderate", pattern="^(Sedentary|Light|Moderate|Active)$")
    work_routine: str | None = Field(default=None, max_length=120)
    diet_preference: str = Field(default="Vegetarian", pattern="^(Vegetarian|Non-Vegetarian|Eggetarian|Vegan)$")
    allergies: str | None = Field(default=None, max_length=500)
    food_preferences: str | None = Field(default=None, max_length=500)
    food_budget: str = Field(default="Moderate", pattern="^(Budget|Moderate|Flexible)$")

    preferred_workout_time: str = Field(default="Morning", pattern="^(Morning|Evening|Flexible)$")
    days_per_week: int = Field(default=5, ge=2, le=7)
    session_duration_minutes: int = Field(default=60, ge=20, le=150)
    injuries_or_limitations: str | None = Field(default=None, max_length=1000)
    medical_notes: str | None = Field(default=None, max_length=1000)
    progress_photo_consent: bool = False
    auto_generate_plan: bool = True


class TrainerPlanReviewRequest(BaseModel):
    approve: bool = True
    title: str | None = Field(default=None, max_length=160)
    daily_calorie_target: int | None = Field(default=None, ge=1000, le=6000)
    protein_target_g: int | None = Field(default=None, ge=30, le=400)
    carbs_target_g: int | None = Field(default=None, ge=30, le=700)
    fats_target_g: int | None = Field(default=None, ge=20, le=250)
    workout_split: list[dict[str, Any]] | None = None
    diet_plan: dict[str, Any] | None = None
    trainer_notes: str | None = Field(default=None, max_length=1500)


class MemberPlanResponseRequest(BaseModel):
    accept: bool = True
    comments: str | None = Field(default=None, max_length=1000)
