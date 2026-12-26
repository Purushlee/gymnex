from datetime import date, datetime
from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.utils.time import utc_now


class GymCapacitySetting(Base):
    __tablename__ = "gym_capacity_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    gym_id: Mapped[int] = mapped_column(Integer, unique=True, nullable=False, default=1)
    default_slot_capacity: Mapped[int] = mapped_column(Integer, default=50, nullable=False)
    opening_time: Mapped[str] = mapped_column(String(10), default="05:30", nullable=False)
    closing_time: Mapped[str] = mapped_column(String(10), default="22:00", nullable=False)
    allow_unscheduled_visits: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    checkin_qr_code: Mapped[str] = mapped_column(String(100), default="GYMNEX-GYM-1-CHECKIN", nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class GymTimeSlot(Base):
    __tablename__ = "gym_time_slots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    gym_id: Mapped[int] = mapped_column(Integer, nullable=False, default=1, index=True)
    label: Mapped[str] = mapped_column(String(80), nullable=False)
    start_time: Mapped[str] = mapped_column(String(10), nullable=False)
    end_time: Mapped[str] = mapped_column(String(10), nullable=False)
    max_capacity: Mapped[int] = mapped_column(Integer, default=50, nullable=False)
    slot_type: Mapped[str] = mapped_column(String(30), default="general", nullable=False)
    trainer_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("trainer_profiles.id"), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    trainer = relationship("TrainerProfile")


class GymHoliday(Base):
    __tablename__ = "gym_holidays"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    gym_id: Mapped[int] = mapped_column(Integer, nullable=False, default=1, index=True)
    holiday_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    reason: Mapped[str] = mapped_column(String(200), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class SlotBooking(Base):
    __tablename__ = "slot_bookings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    gym_id: Mapped[int] = mapped_column(Integer, nullable=False, default=1, index=True)
    slot_id: Mapped[int] = mapped_column(Integer, ForeignKey("gym_time_slots.id"), nullable=False, index=True)
    member_id: Mapped[int] = mapped_column(Integer, ForeignKey("member_profiles.id"), nullable=False, index=True)
    booking_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(30), default="booked", nullable=False, index=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    slot = relationship("GymTimeSlot")
    member = relationship("MemberProfile")


class GymCheckin(Base):
    __tablename__ = "gym_checkins"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    gym_id: Mapped[int] = mapped_column(Integer, nullable=False, default=1, index=True)
    member_id: Mapped[int] = mapped_column(Integer, ForeignKey("member_profiles.id"), nullable=False, index=True)
    booking_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("slot_bookings.id"), nullable=True)
    slot_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("gym_time_slots.id"), nullable=True, index=True)
    checkin_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    checked_in_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    checked_out_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    checkin_method: Mapped[str] = mapped_column(String(30), default="qr_scan", nullable=False)
    visit_type: Mapped[str] = mapped_column(String(30), default="booked", nullable=False)

    member = relationship("MemberProfile")
    slot = relationship("GymTimeSlot")
    booking = relationship("SlotBooking")
