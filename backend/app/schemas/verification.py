from datetime import date
from decimal import Decimal
from pydantic import BaseModel, Field


class SubmitVerificationRequest(BaseModel):
    member_notes: str | None = Field(default=None, max_length=1000)


class ExerciseReviewInput(BaseModel):
    workout_exercise_id: int
    action: str = Field(pattern="^(confirm|request_correction|mark_incomplete)$")
    comment: str | None = Field(default=None, max_length=500)


class WorkoutReviewRequest(BaseModel):
    approve_mission: bool = True
    trainer_feedback: str | None = Field(default=None, max_length=1000)
    exercises: list[ExerciseReviewInput] = Field(default_factory=list)


class MeasurementCreateRequest(BaseModel):
    recorded_date: date | None = None
    weight_kg: Decimal | None = Field(default=None, gt=0, le=500)
    waist_cm: Decimal | None = Field(default=None, gt=0, le=300)
    chest_cm: Decimal | None = Field(default=None, gt=0, le=300)
    hips_cm: Decimal | None = Field(default=None, gt=0, le=300)
    arms_cm: Decimal | None = Field(default=None, gt=0, le=150)
    body_fat_pct: Decimal | None = Field(default=None, gt=0, le=80)
    notes: str | None = Field(default=None, max_length=1000)
    photo_url: str | None = Field(default=None, max_length=500)
    photo_consent: bool = False


class TrainerNoteCreateRequest(BaseModel):
    daily_workout_id: int | None = None
    note: str = Field(min_length=2, max_length=2000)
    is_pinned: bool = False
