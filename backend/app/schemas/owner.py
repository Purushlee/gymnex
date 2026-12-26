from datetime import date, datetime
from decimal import Decimal
from pydantic import BaseModel, EmailStr, Field


class OwnerMemberCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(min_length=7, max_length=30)
    password: str = Field(min_length=6, max_length=128)
    fitness_goal: str | None = Field(default=None, max_length=120)
    gender: str | None = Field(default=None, max_length=30)
    date_of_birth: date | None = None
    height_cm: Decimal | None = Field(default=None, gt=0, le=300)
    weight_kg: Decimal | None = Field(default=None, gt=0, le=500)
    emergency_contact: str | None = Field(default=None, max_length=120)
    notes: str | None = None


class OwnerMemberUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, min_length=7, max_length=30)
    fitness_goal: str | None = Field(default=None, max_length=120)
    gender: str | None = Field(default=None, max_length=30)
    date_of_birth: date | None = None
    height_cm: Decimal | None = Field(default=None, gt=0, le=300)
    weight_kg: Decimal | None = Field(default=None, gt=0, le=500)
    emergency_contact: str | None = Field(default=None, max_length=120)
    notes: str | None = None
    is_active: bool | None = None


class MemberSummaryOut(BaseModel):
    id: int
    user_id: int
    member_code: str
    full_name: str
    email: EmailStr
    phone: str | None = None
    fitness_goal: str | None = None
    is_active: bool
    profile_photo_url: str | None = None
    subscription_status: str | None = None
    plan_name: str | None = None
    subscription_end_date: date | None = None
    trainer_name: str | None = None
    created_at: datetime


class OwnerTrainerCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(min_length=7, max_length=30)
    password: str = Field(min_length=6, max_length=128)
    specialization: str | None = Field(default=None, max_length=150)
    experience_years: int = Field(default=0, ge=0, le=60)
    description: str | None = None
    profile_photo_url: str | None = Field(default=None, max_length=500)


class OwnerTrainerUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, min_length=7, max_length=30)
    specialization: str | None = Field(default=None, max_length=150)
    experience_years: int | None = Field(default=None, ge=0, le=60)
    description: str | None = None
    profile_photo_url: str | None = Field(default=None, max_length=500)
    is_active: bool | None = None


class TrainerSummaryOut(BaseModel):
    id: int
    user_id: int
    trainer_code: str
    full_name: str
    email: EmailStr
    phone: str | None = None
    specialization: str | None = None
    experience_years: int
    description: str | None = None
    profile_photo_url: str | None = None
    is_active: bool
    assigned_clients_count: int = 0
    created_at: datetime


class PlanCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    duration_days: int = Field(gt=0, le=1825)
    amount: Decimal = Field(gt=0)
    description: str | None = None
    benefits: str | None = None
    is_active: bool = True


class PlanUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    duration_days: int | None = Field(default=None, gt=0, le=1825)
    amount: Decimal | None = Field(default=None, gt=0)
    description: str | None = None
    benefits: str | None = None
    is_active: bool | None = None


class PlanOut(BaseModel):
    id: int
    name: str
    duration_days: int
    amount: Decimal
    description: str | None = None
    benefits: str | None = None
    is_active: bool
    active_subscriptions_count: int = 0
    created_at: datetime

    model_config = {"from_attributes": True}


class DietMealItem(BaseModel):
    meal: str = Field(min_length=1, max_length=60)
    items: str = Field(min_length=1, max_length=500)
    alternatives: str = Field(default="", max_length=500)
    calories: int | None = Field(default=None, ge=0, le=5000)


class DietPlanCreateRequest(BaseModel):
    member_id: int
    title: str = Field(min_length=2, max_length=160)
    goal_summary: str | None = Field(default=None, max_length=500)
    diet_preference: str = Field(default="Vegetarian", max_length=40)
    daily_calorie_target: int = Field(default=2000, ge=800, le=7000)
    protein_target_g: int = Field(default=120, ge=20, le=400)
    carbs_target_g: int = Field(default=220, ge=20, le=800)
    fats_target_g: int = Field(default=65, ge=10, le=300)
    meals: list[DietMealItem] = Field(min_length=1)
    notes: str | None = Field(default=None, max_length=1500)


class PaymentRejectRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class PaymentAdminOut(BaseModel):
    id: int
    member_id: int
    member_code: str
    member_name: str
    member_phone: str | None = None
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


class SubscriptionAdminOut(BaseModel):
    id: int
    member_id: int
    member_code: str
    member_name: str
    plan_name: str
    duration_days: int
    amount: Decimal
    start_date: date | None = None
    end_date: date | None = None
    status: str
    payment_id: int | None = None
    notes: str | None = None
    created_at: datetime


class SubscriptionCorrectionRequest(BaseModel):
    status: str = Field(pattern="^(active|expired|pending|cancelled)$")
    start_date: date | None = None
    end_date: date | None = None
    notes: str = Field(min_length=3, max_length=500)
