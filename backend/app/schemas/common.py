from datetime import datetime
from pydantic import BaseModel, EmailStr, Field


class NotificationOut(BaseModel):
    id: int
    title: str
    message: str
    category: str
    is_read: bool
    link: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class GymSettingsOut(BaseModel):
    id: int
    gym_name: str
    logo_url: str | None = None
    address: str | None = None
    contact_number: str | None = None
    email: str | None = None
    upi_id: str | None = None
    gpay_qr_url: str | None = None
    timezone: str
    allow_trainer_contact_to_member: bool
    payment_instructions: str | None = None

    model_config = {"from_attributes": True}


class GymSettingsUpdate(BaseModel):
    gym_name: str = Field(min_length=2, max_length=150)
    logo_url: str | None = Field(default=None, max_length=500)
    address: str | None = None
    contact_number: str | None = Field(default=None, max_length=30)
    email: EmailStr | None = None
    upi_id: str | None = Field(default=None, max_length=120)
    gpay_qr_url: str | None = Field(default=None, max_length=500)
    timezone: str = Field(default="Asia/Kolkata", max_length=64)
    allow_trainer_contact_to_member: bool = True
    payment_instructions: str | None = None


class UploadResponse(BaseModel):
    url: str
    filename: str
