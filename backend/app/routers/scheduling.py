from datetime import date, timedelta
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.constants import BookingStatus
from app.database.session import get_db
from app.dependencies.auth import (
    get_current_member_profile,
    get_current_owner,
    get_current_trainer_profile,
)
from app.models.profiles import MemberProfile, TrainerProfile
from app.models.scheduling import GymCheckin, GymHoliday, GymTimeSlot, SlotBooking
from app.models.user import User
from app.schemas.scheduling import (
    CapacitySettingsUpdate,
    CheckinRequest,
    HolidayCreate,
    SlotBookingCreate,
    TimeSlotCreate,
    TimeSlotUpdate,
)
from app.services.attendance_service import get_gym_timezone
from app.services.scheduling_service import (
    book_gym_slot,
    checkin_member,
    checkout_member,
    get_or_create_capacity_settings,
    get_slots_with_occupancy,
)
from app.utils.time import gym_today

router = APIRouter(tags=["Scheduling & Occupancy"])


# --- Owner Scheduling Endpoints ---
@router.get("/owner/schedule/capacity")
def owner_get_capacity(owner: User = Depends(get_current_owner), db: Session = Depends(get_db)):
    cfg = get_or_create_capacity_settings(db, owner.gym_id)
    return {
        "default_slot_capacity": cfg.default_slot_capacity,
        "opening_time": cfg.opening_time,
        "closing_time": cfg.closing_time,
        "allow_unscheduled_visits": cfg.allow_unscheduled_visits,
        "checkin_qr_code": cfg.checkin_qr_code,
    }


@router.put("/owner/schedule/capacity")
def owner_update_capacity(
    payload: CapacitySettingsUpdate,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    cfg = get_or_create_capacity_settings(db, owner.gym_id)
    cfg.default_slot_capacity = payload.default_slot_capacity
    cfg.opening_time = payload.opening_time
    cfg.closing_time = payload.closing_time
    cfg.allow_unscheduled_visits = payload.allow_unscheduled_visits
    cfg.checkin_qr_code = payload.checkin_qr_code.strip()
    db.commit()
    db.refresh(cfg)
    return {"message": "Capacity settings saved", "checkin_qr_code": cfg.checkin_qr_code}


@router.get("/owner/schedule/slots")
def owner_list_slots(owner: User = Depends(get_current_owner), db: Session = Depends(get_db)):
    slots = (
        db.query(GymTimeSlot)
        .options(joinedload(GymTimeSlot.trainer).joinedload(TrainerProfile.user))
        .filter(GymTimeSlot.gym_id == owner.gym_id)
        .order_by(GymTimeSlot.start_time.asc())
        .all()
    )
    return [
        {
            "id": s.id,
            "label": s.label,
            "start_time": s.start_time,
            "end_time": s.end_time,
            "max_capacity": s.max_capacity,
            "slot_type": s.slot_type,
            "trainer_id": s.trainer_id,
            "trainer_name": s.trainer.user.full_name if s.trainer and s.trainer.user else None,
            "is_active": s.is_active,
        }
        for s in slots
    ]


@router.post("/owner/schedule/slots", status_code=status.HTTP_201_CREATED)
def owner_create_slot(
    payload: TimeSlotCreate,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    slot = GymTimeSlot(
        gym_id=owner.gym_id,
        label=payload.label.strip(),
        start_time=payload.start_time,
        end_time=payload.end_time,
        max_capacity=payload.max_capacity,
        slot_type=payload.slot_type,
        trainer_id=payload.trainer_id,
        is_active=payload.is_active,
    )
    db.add(slot)
    db.commit()
    db.refresh(slot)
    return {"id": slot.id, "label": slot.label, "message": "Time slot created"}


@router.put("/owner/schedule/slots/{slot_id}")
def owner_update_slot(
    slot_id: int,
    payload: TimeSlotUpdate,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    slot = db.query(GymTimeSlot).filter(GymTimeSlot.id == slot_id, GymTimeSlot.gym_id == owner.gym_id).first()
    if not slot:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Time slot not found")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(slot, field, val)
    db.commit()
    return {"message": "Time slot updated"}


@router.get("/owner/schedule/holidays")
def owner_list_holidays(owner: User = Depends(get_current_owner), db: Session = Depends(get_db)):
    rows = (
        db.query(GymHoliday)
        .filter(GymHoliday.gym_id == owner.gym_id)
        .order_by(GymHoliday.holiday_date.asc())
        .all()
    )
    return [{"id": h.id, "holiday_date": h.holiday_date, "reason": h.reason} for h in rows]


@router.post("/owner/schedule/holidays", status_code=status.HTTP_201_CREATED)
def owner_add_holiday(
    payload: HolidayCreate,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    h = GymHoliday(gym_id=owner.gym_id, holiday_date=payload.holiday_date, reason=payload.reason.strip())
    db.add(h)
    db.commit()
    db.refresh(h)
    return {"id": h.id, "holiday_date": h.holiday_date, "reason": h.reason}


@router.delete("/owner/schedule/holidays/{holiday_id}")
def owner_delete_holiday(
    holiday_id: int,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    h = db.query(GymHoliday).filter(GymHoliday.id == holiday_id, GymHoliday.gym_id == owner.gym_id).first()
    if not h:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Holiday not found")
    db.delete(h)
    db.commit()
    return {"message": "Holiday removed"}


@router.get("/owner/schedule/occupancy")
def owner_schedule_occupancy(
    target_date: date | None = Query(default=None),
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    tz = get_gym_timezone(db, owner.gym_id)
    chosen = target_date or gym_today(tz)
    data = get_slots_with_occupancy(db, owner.gym_id, chosen)
    active_checkins = (
        db.query(GymCheckin)
        .options(joinedload(GymCheckin.member).joinedload(MemberProfile.user), joinedload(GymCheckin.slot))
        .filter(GymCheckin.gym_id == owner.gym_id, GymCheckin.checkin_date == chosen)
        .order_by(GymCheckin.checked_in_at.desc())
        .all()
    )
    data["checkins"] = [
        {
            "id": c.id,
            "member_name": c.member.user.full_name,
            "member_code": c.member.member_code,
            "slot_label": c.slot.label if c.slot else "Walk-in / Any",
            "visit_type": c.visit_type,
            "checkin_method": c.checkin_method,
            "checked_in_at": c.checked_in_at,
            "checked_out_at": c.checked_out_at,
        }
        for c in active_checkins
    ]
    bookings = (
        db.query(SlotBooking)
        .options(joinedload(SlotBooking.member).joinedload(MemberProfile.user), joinedload(SlotBooking.slot))
        .filter(SlotBooking.gym_id == owner.gym_id, SlotBooking.booking_date == chosen)
        .order_by(SlotBooking.created_at.desc())
        .all()
    )
    data["bookings"] = [
        {
            "id": b.id,
            "slot_id": b.slot_id,
            "slot_label": b.slot.label if b.slot else "",
            "start_time": b.slot.start_time if b.slot else "",
            "end_time": b.slot.end_time if b.slot else "",
            "member_id": b.member_id,
            "member_code": b.member.member_code,
            "member_name": b.member.user.full_name,
            "booking_date": b.booking_date,
            "status": b.status,
            "notes": b.notes,
        }
        for b in bookings
    ]
    week_days = []
    for offset in range(7):
        d = chosen + timedelta(days=offset)
        day_bookings = (
            db.query(func.count(SlotBooking.id))
            .filter(
                SlotBooking.gym_id == owner.gym_id,
                SlotBooking.booking_date == d,
                SlotBooking.status.in_([BookingStatus.BOOKED.value, BookingStatus.CHECKED_IN.value, BookingStatus.COMPLETED.value]),
            )
            .scalar()
            or 0
        )
        week_days.append({"date": d, "day": d.strftime("%a"), "bookings_count": day_bookings})
    data["week_schedule"] = week_days
    return data


@router.patch("/owner/schedule/bookings/{booking_id}/cancel")
def owner_cancel_booking(
    booking_id: int,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    b = db.query(SlotBooking).filter(SlotBooking.id == booking_id, SlotBooking.gym_id == owner.gym_id).first()
    if not b:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")
    if b.status != BookingStatus.BOOKED.value:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only pending bookings can be cancelled")
    b.status = BookingStatus.CANCELLED.value
    db.commit()
    return {"message": "Booking cancelled by owner"}


# --- Trainer Schedule Endpoints ---
@router.get("/trainer/schedule")
def trainer_schedule_view(
    target_date: date | None = Query(default=None),
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    tz = get_gym_timezone(db, trainer.gym_id)
    chosen = target_date or gym_today(tz)
    return get_slots_with_occupancy(db, trainer.gym_id, chosen)


@router.post("/trainer/schedule/slots", status_code=status.HTTP_201_CREATED)
def trainer_create_personal_slot(
    payload: TimeSlotCreate,
    trainer: TrainerProfile = Depends(get_current_trainer_profile),
    db: Session = Depends(get_db),
):
    slot = GymTimeSlot(
        gym_id=trainer.gym_id,
        label=payload.label.strip(),
        start_time=payload.start_time,
        end_time=payload.end_time,
        max_capacity=payload.max_capacity,
        slot_type="personal_training",
        trainer_id=trainer.id,
        is_active=True,
    )
    db.add(slot)
    db.commit()
    db.refresh(slot)
    return {"id": slot.id, "label": slot.label, "message": "Personal training slot added"}


# --- Member Schedule & Check-in Endpoints ---
@router.get("/member/schedule/slots")
def member_list_slots(
    target_date: date | None = Query(default=None),
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    tz = get_gym_timezone(db, member.gym_id)
    chosen = target_date or gym_today(tz)
    return get_slots_with_occupancy(db, member.gym_id, chosen, member_id=member.id)


@router.post("/member/schedule/bookings", status_code=status.HTTP_201_CREATED)
def member_book_slot(
    payload: SlotBookingCreate,
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    booking = book_gym_slot(db, member, payload.slot_id, payload.booking_date, payload.notes)
    return {"id": booking.id, "status": booking.status, "booking_date": booking.booking_date, "message": "Slot booked"}


@router.get("/member/schedule/bookings")
def member_my_bookings(
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(SlotBooking)
        .options(joinedload(SlotBooking.slot))
        .filter(SlotBooking.member_id == member.id)
        .order_by(SlotBooking.booking_date.desc(), SlotBooking.created_at.desc())
        .limit(30)
        .all()
    )
    return [
        {
            "id": b.id,
            "slot_id": b.slot_id,
            "slot_label": b.slot.label if b.slot else "",
            "start_time": b.slot.start_time if b.slot else "",
            "end_time": b.slot.end_time if b.slot else "",
            "booking_date": b.booking_date,
            "status": b.status,
            "notes": b.notes,
        }
        for b in rows
    ]


@router.delete("/member/schedule/bookings/{booking_id}")
def member_cancel_booking(
    booking_id: int,
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    b = (
        db.query(SlotBooking)
        .filter(SlotBooking.id == booking_id, SlotBooking.member_id == member.id)
        .first()
    )
    if not b:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")
    if b.status != BookingStatus.BOOKED.value:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only pending bookings can be cancelled")
    b.status = BookingStatus.CANCELLED.value
    db.commit()
    return {"message": "Booking cancelled"}


@router.get("/member/checkin/status")
def member_checkin_status(
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    tz = get_gym_timezone(db, member.gym_id)
    today = gym_today(tz)
    cfg = get_or_create_capacity_settings(db, member.gym_id)

    active = (
        db.query(GymCheckin)
        .options(joinedload(GymCheckin.slot))
        .filter(
            GymCheckin.member_id == member.id,
            GymCheckin.checkin_date == today,
            GymCheckin.checked_out_at.is_(None),
        )
        .first()
    )
    total_occupancy = (
        db.query(func.count(GymCheckin.id))
        .filter(
            GymCheckin.gym_id == member.gym_id,
            GymCheckin.checkin_date == today,
            GymCheckin.checked_out_at.is_(None),
        )
        .scalar()
        or 0
    )
    return {
        "is_checked_in": active is not None,
        "active_checkin": (
            {
                "id": active.id,
                "checked_in_at": active.checked_in_at,
                "visit_type": active.visit_type,
                "slot_label": active.slot.label if active.slot else "Walk-in",
            }
            if active
            else None
        ),
        "gym_current_occupancy": total_occupancy,
        "allow_unscheduled_visits": cfg.allow_unscheduled_visits,
        "demo_qr_code": cfg.checkin_qr_code,
    }


@router.post("/member/checkin", status_code=status.HTTP_201_CREATED)
def member_checkin(
    payload: CheckinRequest,
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    c = checkin_member(db, member, qr_code=payload.qr_code, slot_id=payload.slot_id, method=payload.method)
    return {
        "id": c.id,
        "visit_type": c.visit_type,
        "checked_in_at": c.checked_in_at,
        "message": "Checked in to the gym!",
    }


@router.post("/member/checkout")
def member_checkout(
    member: MemberProfile = Depends(get_current_member_profile),
    db: Session = Depends(get_db),
):
    c = checkout_member(db, member)
    return {"id": c.id, "checked_out_at": c.checked_out_at, "message": "Checked out successfully!"}
