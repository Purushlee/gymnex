from datetime import date
from pydantic import BaseModel, Field


class CapacitySettingsUpdate(BaseModel):
    default_slot_capacity: int = Field(ge=5, le=500)
    opening_time: str = Field(min_length=4, max_length=10)
    closing_time: str = Field(min_length=4, max_length=10)
    allow_unscheduled_visits: bool = True
    checkin_qr_code: str = Field(min_length=4, max_length=100)


class TimeSlotCreate(BaseModel):
    label: str = Field(min_length=2, max_length=80)
    start_time: str = Field(min_length=4, max_length=10)
    end_time: str = Field(min_length=4, max_length=10)
    max_capacity: int = Field(default=50, ge=1, le=500)
    slot_type: str = Field(default="general", pattern="^(general|personal_training|group_class)$")
    trainer_id: int | None = None
    is_active: bool = True


class TimeSlotUpdate(BaseModel):
    label: str | None = Field(default=None, min_length=2, max_length=80)
    start_time: str | None = Field(default=None, min_length=4, max_length=10)
    end_time: str | None = Field(default=None, min_length=4, max_length=10)
    max_capacity: int | None = Field(default=None, ge=1, le=500)
    slot_type: str | None = Field(default=None, pattern="^(general|personal_training|group_class)$")
    trainer_id: int | None = None
    is_active: bool | None = None


class HolidayCreate(BaseModel):
    holiday_date: date
    reason: str = Field(min_length=2, max_length=200)


class SlotBookingCreate(BaseModel):
    slot_id: int
    booking_date: date
    notes: str | None = Field(default=None, max_length=500)


class CheckinRequest(BaseModel):
    qr_code: str | None = Field(default=None, max_length=100)
    slot_id: int | None = None
    method: str = Field(default="qr_scan", pattern="^(qr_scan|manual_desk)$")
