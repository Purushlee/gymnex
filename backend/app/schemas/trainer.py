from datetime import date, datetime
from pydantic import BaseModel, Field


class ExerciseCreate(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    muscle_group: str = Field(min_length=2, max_length=50)
    equipment: str | None = Field(default=None, max_length=100)
    difficulty: str = Field(default="Beginner", pattern="^(Beginner|Intermediate|Advanced)$")
    instructions: str | None = None
    default_sets: int = Field(default=3, ge=1, le=20)
    default_reps: int = Field(default=12, ge=1, le=200)
    default_rest_seconds: int = Field(default=60, ge=0, le=600)
    media_url: str | None = Field(default=None, max_length=500)
    thumbnail_url: str | None = Field(default=None, max_length=500)


class ExerciseUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    muscle_group: str | None = Field(default=None, min_length=2, max_length=50)
    equipment: str | None = Field(default=None, max_length=100)
    difficulty: str | None = Field(default=None, pattern="^(Beginner|Intermediate|Advanced)$")
    instructions: str | None = None
    default_sets: int | None = Field(default=None, ge=1, le=20)
    default_reps: int | None = Field(default=None, ge=1, le=200)
    default_rest_seconds: int | None = Field(default=None, ge=0, le=600)
    media_url: str | None = Field(default=None, max_length=500)
    thumbnail_url: str | None = Field(default=None, max_length=500)
    is_archived: bool | None = None


class ExerciseOut(BaseModel):
    id: int
    name: str
    muscle_group: str
    equipment: str | None = None
    difficulty: str
    instructions: str | None = None
    default_sets: int
    default_reps: int
    default_rest_seconds: int
    media_url: str | None = None
    thumbnail_url: str | None = None
    is_global: bool
    created_by_user_id: int | None = None
    is_archived: bool
    can_edit: bool = False
    created_at: datetime


class WorkoutTemplateExerciseInput(BaseModel):
    exercise_id: int
    order_index: int = Field(default=0, ge=0)
    sets: int = Field(default=3, ge=1, le=20)
    reps: int = Field(default=12, ge=1, le=200)
    rest_seconds: int = Field(default=60, ge=0, le=600)
    instructions: str | None = None


class WorkoutTemplateCreate(BaseModel):
    title: str = Field(min_length=2, max_length=150)
    description: str | None = None
    target_muscle_group: str | None = Field(default=None, max_length=80)
    exercises: list[WorkoutTemplateExerciseInput] = Field(min_length=1)


class WorkoutExerciseInput(BaseModel):
    exercise_id: int
    order_index: int = Field(default=0, ge=0)
    target_sets: int = Field(default=3, ge=1, le=20)
    target_reps: int = Field(default=12, ge=1, le=200)
    rest_seconds: int = Field(default=60, ge=0, le=600)
    notes: str | None = None


class DailyWorkoutAssignRequest(BaseModel):
    member_id: int
    workout_date: date
    title: str = Field(min_length=2, max_length=150)
    notes: str | None = None
    is_rest_day: bool = False
    exercises: list[WorkoutExerciseInput] = Field(default_factory=list)


class ClientRequestAction(BaseModel):
    action: str = Field(pattern="^(accept|reject|disconnect)$")


class ClientMeasurementUpdate(BaseModel):
    body_measurements_json: str | None = None
    notes: str | None = None
