from datetime import date
from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.constants import BookingStatus
from app.models.profiles import MemberProfile, TrainerProfile
from app.models.scheduling import (
    GymCapacitySetting,
    GymCheckin,
    GymHoliday,
    GymTimeSlot,
    SlotBooking,
)
from app.services.attendance_service import get_gym_timezone
from app.services.notification_service import create_notification
from app.utils.time import gym_today, utc_now


def get_or_create_capacity_settings(db: Session, gym_id: int) -> GymCapacitySetting:
    cfg = db.query(GymCapacitySetting).filter(GymCapacitySetting.gym_id == gym_id).first()
    if not cfg:
        cfg = GymCapacitySetting(gym_id=gym_id)
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


def get_slots_with_occupancy(
    db: Session,
    gym_id: int,
    target_date: date,
    member_id: int | None = None,
) -> dict:
    holiday = (
        db.query(GymHoliday)
        .filter(GymHoliday.gym_id == gym_id, GymHoliday.holiday_date == target_date)
        .first()
    )
    slots = (
        db.query(GymTimeSlot)
        .options(joinedload(GymTimeSlot.trainer).joinedload(TrainerProfile.user))
        .filter(GymTimeSlot.gym_id == gym_id, GymTimeSlot.is_active.is_(True))
        .order_by(GymTimeSlot.start_time.asc())
        .all()
    )

    active_bookings = (
        db.query(SlotBooking.slot_id, func.count(SlotBooking.id))
        .filter(
            SlotBooking.gym_id == gym_id,
            SlotBooking.booking_date == target_date,
            SlotBooking.status.in_(
                [BookingStatus.BOOKED.value, BookingStatus.CHECKED_IN.value, BookingStatus.COMPLETED.value]
            ),
        )
        .group_by(SlotBooking.slot_id)
        .all()
    )
    bookings_map = dict(active_bookings)

    checkins_total = dict(
        db.query(GymCheckin.slot_id, func.count(GymCheckin.id))
        .filter(GymCheckin.gym_id == gym_id, GymCheckin.checkin_date == target_date)
        .group_by(GymCheckin.slot_id)
        .all()
    )
    active_occupancy_by_slot = dict(
        db.query(GymCheckin.slot_id, func.count(GymCheckin.id))
        .filter(
            GymCheckin.gym_id == gym_id,
            GymCheckin.checkin_date == target_date,
            GymCheckin.checked_out_at.is_(None),
        )
        .group_by(GymCheckin.slot_id)
        .all()
    )

    my_bookings_map = {}
    if member_id is not None:
        my_rows = (
            db.query(SlotBooking)
            .filter(
                SlotBooking.member_id == member_id,
                SlotBooking.booking_date == target_date,
                SlotBooking.status.in_([BookingStatus.BOOKED.value, BookingStatus.CHECKED_IN.value]),
            )
            .all()
        )
        my_bookings_map = {b.slot_id: b for b in my_rows}

    total_gym_occupancy = (
        db.query(func.count(GymCheckin.id))
        .filter(
            GymCheckin.gym_id == gym_id,
            GymCheckin.checkin_date == target_date,
            GymCheckin.checked_out_at.is_(None),
        )
        .scalar()
        or 0
    )

    items = []
    for s in slots:
        booked = bookings_map.get(s.id, 0)
        checked_in_count = checkins_total.get(s.id, 0)
        occupancy = active_occupancy_by_slot.get(s.id, 0)
        ratio = booked / s.max_capacity if s.max_capacity > 0 else 1
        crowd_level = "Low" if ratio < 0.5 else ("Moderate" if ratio < 0.85 else "High")
        my_b = my_bookings_map.get(s.id)
        items.append(
            {
                "id": s.id,
                "label": s.label,
                "start_time": s.start_time,
                "end_time": s.end_time,
                "max_capacity": s.max_capacity,
                "slot_type": s.slot_type,
                "trainer_name": s.trainer.user.full_name if s.trainer and s.trainer.user else None,
                "bookings_count": booked,
                "actual_checkins_count": checked_in_count,
                "current_occupancy": occupancy,
                "available_spots": max(s.max_capacity - booked, 0),
                "expected_crowd": crowd_level,
                "my_booking_id": my_b.id if my_b else None,
                "my_booking_status": my_b.status if my_b else None,
            }
        )

    return {
        "date": target_date,
        "is_holiday": holiday is not None,
        "holiday_reason": holiday.reason if holiday else None,
        "total_current_occupancy": total_gym_occupancy,
        "slots": items,
    }


def book_gym_slot(
    db: Session,
    member: MemberProfile,
    slot_id: int,
    booking_date: date,
    notes: str | None = None,
) -> SlotBooking:
    tz = get_gym_timezone(db, member.gym_id)
    today = gym_today(tz)
    if booking_date < today:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot book a slot for a past date")

    holiday = (
        db.query(GymHoliday)
        .filter(GymHoliday.gym_id == member.gym_id, GymHoliday.holiday_date == booking_date)
        .first()
    )
    if holiday:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Gym is closed on {booking_date.isoformat()}: {holiday.reason}",
        )

    slot = (
        db.query(GymTimeSlot)
        .filter(
            GymTimeSlot.id == slot_id,
            GymTimeSlot.gym_id == member.gym_id,
            GymTimeSlot.is_active.is_(True),
        )
        .first()
    )
    if not slot:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Time slot not found")

    duplicate = (
        db.query(SlotBooking)
        .filter(
            SlotBooking.member_id == member.id,
            SlotBooking.slot_id == slot.id,
            SlotBooking.booking_date == booking_date,
            SlotBooking.status.in_([BookingStatus.BOOKED.value, BookingStatus.CHECKED_IN.value]),
        )
        .first()
    )
    if duplicate:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="You already booked this slot")

    booked_count = (
        db.query(func.count(SlotBooking.id))
        .filter(
            SlotBooking.slot_id == slot.id,
            SlotBooking.booking_date == booking_date,
            SlotBooking.status.in_(
                [BookingStatus.BOOKED.value, BookingStatus.CHECKED_IN.value, BookingStatus.COMPLETED.value]
            ),
        )
        .scalar()
        or 0
    )
    if booked_count >= slot.max_capacity:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This time slot is at full capacity")

    booking = SlotBooking(
        gym_id=member.gym_id,
        slot_id=slot.id,
        member_id=member.id,
        booking_date=booking_date,
        status=BookingStatus.BOOKED.value,
        notes=notes,
    )
    db.add(booking)
    create_notification(
        db=db,
        user_id=member.user_id,
        title="Gym Slot Confirmed",
        message=f"Booked {slot.label} on {booking_date.isoformat()}. Remember to scan QR at reception on arrival.",
        category="schedule",
        link="/member/schedule",
        gym_id=member.gym_id,
    )
    db.commit()
    db.refresh(booking)
    return booking


def checkin_member(
    db: Session,
    member: MemberProfile,
    qr_code: str | None = None,
    slot_id: int | None = None,
    method: str = "qr_scan",
) -> GymCheckin:
    tz = get_gym_timezone(db, member.gym_id)
    today = gym_today(tz)
    cfg = get_or_create_capacity_settings(db, member.gym_id)

    if method == "qr_scan" and qr_code and qr_code.strip() != cfg.checkin_qr_code:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid gym check-in QR code")

    active_checkin = (
        db.query(GymCheckin)
        .filter(
            GymCheckin.member_id == member.id,
            GymCheckin.checkin_date == today,
            GymCheckin.checked_out_at.is_(None),
        )
        .first()
    )
    if active_checkin:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="You are already checked into the gym")

    booking_query = db.query(SlotBooking).filter(
        SlotBooking.member_id == member.id,
        SlotBooking.booking_date == today,
        SlotBooking.status == BookingStatus.BOOKED.value,
    )
    if slot_id is not None:
        booking_query = booking_query.filter(SlotBooking.slot_id == slot_id)
    booking = booking_query.order_by(SlotBooking.created_at.asc()).first()

    if not booking and not cfg.allow_unscheduled_visits:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Unscheduled visits are disabled. Please book an available slot first.",
        )

    visit_type = "booked" if booking else "unscheduled_visit"
    resolved_slot_id = booking.slot_id if booking else slot_id

    if booking:
        booking.status = BookingStatus.CHECKED_IN.value

    checkin = GymCheckin(
        gym_id=member.gym_id,
        member_id=member.id,
        booking_id=booking.id if booking else None,
        slot_id=resolved_slot_id,
        checkin_date=today,
        checked_in_at=utc_now(),
        checkin_method=method,
        visit_type=visit_type,
    )
    db.add(checkin)
    db.commit()
    db.refresh(checkin)
    return checkin


def checkout_member(db: Session, member: MemberProfile) -> GymCheckin:
    tz = get_gym_timezone(db, member.gym_id)
    today = gym_today(tz)
    active = (
        db.query(GymCheckin)
        .filter(
            GymCheckin.member_id == member.id,
            GymCheckin.checkin_date == today,
            GymCheckin.checked_out_at.is_(None),
        )
        .order_by(GymCheckin.checked_in_at.desc())
        .first()
    )
    if not active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No active check-in found for today")

    active.checked_out_at = utc_now()
    if active.booking_id:
        booking = db.query(SlotBooking).filter(SlotBooking.id == active.booking_id).first()
        if booking and booking.status == BookingStatus.CHECKED_IN.value:
            booking.status = BookingStatus.COMPLETED.value
    db.commit()
    db.refresh(active)
    return active
