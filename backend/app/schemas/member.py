from datetime import date, datetime
from decimal import Decimal
from pydantic import BaseModel, Field


class MemberProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, min_length=7, max_length=30)
    fitness_goal: str | None = Field(default=None, max_length=120)
    date_of_birth: date | None = None
    gender: str | None = Field(default=None, max_length=30)
    height_cm: Decimal | None = Field(default=None, gt=0, le=300)
    weight_kg: Decimal | None = Field(default=None, gt=0, le=500)
    profile_photo_url: str | None = Field(default=None, max_length=500)
    emergency_contact: str | None = Field(default=None, max_length=120)


class PaymentSubmitRequest(BaseModel):
    plan_id: int
    utr_number: str = Field(min_length=6, max_length=100)
    notes: str | None = Field(default=None, max_length=500)


class TrainerRequestCreate(BaseModel):
    trainer_id: int
    request_message: str | None = Field(default=None, max_length=500)


class CompleteSetRequest(BaseModel):
    actual_reps: int | None = Field(default=None, ge=1, le=500)
    weight_kg: Decimal | None = Field(default=None, ge=0, le=1000)
    completed: bool = True


class MemberPaymentOut(BaseModel):
    id: int
    plan_id: int
    plan_name: str
    duration_days: int
    amount: Decimal
    utr_number: str
    payment_method: str
    status: str
    receipt_number: str | None = None
    submitted_at: datetime
    reviewed_at: datetime | None = None
    rejection_reason: str | None = None
    notes: str | None = None
