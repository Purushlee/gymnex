import csv
import io
import json
from datetime import date, timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.constants import (
    AIPlanStatus,
    AttendanceStatus,
    PaymentStatus,
    SubscriptionStatus,
    TrainerClientStatus,
    UserRole,
    WorkoutStatus,
)
from app.core.security import hash_password
from app.database.session import get_db
from app.dependencies.auth import get_current_owner
from app.models.attendance import AttendanceLog
from app.models.fitmind import AIFitnessPlan
from app.models.membership import MembershipPlan, Payment, Subscription
from app.models.profiles import MemberProfile, TrainerClient, TrainerProfile
from app.models.scheduling import GymCheckin, GymTimeSlot, SlotBooking
from app.models.user import GymSettings, User
from app.models.workout import DailyWorkout, Exercise, WorkoutExercise, WorkoutTemplate, WorkoutTemplateExercise
from app.schemas.common import GymSettingsOut, GymSettingsUpdate
from app.schemas.owner import (
    DietPlanCreateRequest,
    MemberSummaryOut,
    OwnerMemberCreate,
    OwnerMemberUpdate,
    OwnerTrainerCreate,
    OwnerTrainerUpdate,
    PaymentAdminOut,
    PaymentRejectRequest,
    PlanCreate,
    PlanOut,
    PlanUpdate,
    SubscriptionAdminOut,
    SubscriptionCorrectionRequest,
    TrainerSummaryOut,
)
from app.services.attendance_service import calculate_streaks, get_gym_timezone, sync_member_past_attendance
from app.services.audit_service import record_audit_log
from app.services.fitmind_service import DIET_DISCLAIMER, serialize_fitmind_plan
from app.services.notification_service import create_notification
from app.services.payment_service import approve_payment, reject_payment, sync_expired_subscriptions
from app.services.scheduling_service import get_or_create_capacity_settings, get_slots_with_occupancy
from app.services.workout_service import serialize_workout
from app.utils.time import gym_today, utc_now

router = APIRouter(prefix="/owner", tags=["Owner"])


def _next_code(db: Session, prefix: str, model_cls, col_name: str, gym_id: int) -> str:
    count = db.query(func.count(model_cls.id)).filter(model_cls.gym_id == gym_id).scalar() or 0
    seq = count + 1
    while True:
        candidate = f"{prefix}{seq:03d}"
        exists = db.query(model_cls).filter(getattr(model_cls, col_name) == candidate).first()
        if not exists:
            return candidate
        seq += 1


@router.get("/dashboard")
def get_owner_dashboard(
    period: str = Query(default="30d", alias="range", pattern="^(7d|30d|90d|1y)$"),
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    gym_id = owner.gym_id
    sync_expired_subscriptions(db, gym_id)
    tz_name = get_gym_timezone(db, gym_id)
    today = gym_today(tz_name)
    yesterday = today - timedelta(days=1)

    total_members = db.query(func.count(MemberProfile.id)).filter(MemberProfile.gym_id == gym_id).scalar() or 0
    total_trainers_all = db.query(func.count(TrainerProfile.id)).filter(TrainerProfile.gym_id == gym_id).scalar() or 0
    total_trainers = (
        db.query(func.count(TrainerProfile.id))
        .join(User, TrainerProfile.user_id == User.id)
        .filter(TrainerProfile.gym_id == gym_id, User.is_active.is_(True))
        .scalar()
        or 0
    )

    active_member_ids = {
        row[0]
        for row in db.query(Subscription.member_id)
        .filter(
            Subscription.gym_id == gym_id,
            Subscription.status == SubscriptionStatus.ACTIVE.value,
            Subscription.end_date >= today,
        )
        .distinct()
        .all()
    }
    active_members = len(active_member_ids)
    expired_memberships = max(total_members - active_members, 0)

    pending_payments = (
        db.query(func.count(Payment.id))
        .filter(Payment.gym_id == gym_id, Payment.status == PaymentStatus.PENDING.value)
        .scalar()
        or 0
    )

    month_start = today.replace(day=1)
    prev_month_end = month_start - timedelta(days=1)
    prev_month_start = prev_month_end.replace(day=1)
    approved_payments = (
        db.query(Payment)
        .filter(Payment.gym_id == gym_id, Payment.status == PaymentStatus.APPROVED.value)
        .all()
    )
    monthly_revenue = sum(
        (p.amount for p in approved_payments if (p.reviewed_at or p.submitted_at).date() >= month_start),
        Decimal("0.00"),
    )
    prev_month_revenue = sum(
        (
            p.amount
            for p in approved_payments
            if prev_month_start <= (p.reviewed_at or p.submitted_at).date() <= prev_month_end
        ),
        Decimal("0.00"),
    )
    revenue_growth_pct = (
        round(float((monthly_revenue - prev_month_revenue) / prev_month_revenue * 100), 1)
        if prev_month_revenue > 0
        else (100.0 if monthly_revenue > 0 else 0.0)
    )

    # Today's & yesterday's check-ins / present attendance
    today_checkins_count = (
        db.query(func.count(GymCheckin.id))
        .filter(GymCheckin.gym_id == gym_id, GymCheckin.checkin_date == today)
        .scalar()
        or 0
    )
    today_present_count = (
        db.query(func.count(AttendanceLog.id))
        .filter(
            AttendanceLog.gym_id == gym_id,
            AttendanceLog.attendance_date == today,
            AttendanceLog.status == AttendanceStatus.PRESENT.value,
        )
        .scalar()
        or 0
    )
    today_checkins = max(today_checkins_count, today_present_count)

    yday_checkins_count = (
        db.query(func.count(GymCheckin.id))
        .filter(GymCheckin.gym_id == gym_id, GymCheckin.checkin_date == yesterday)
        .scalar()
        or 0
    )
    yday_present_count = (
        db.query(func.count(AttendanceLog.id))
        .filter(
            AttendanceLog.gym_id == gym_id,
            AttendanceLog.attendance_date == yesterday,
            AttendanceLog.status == AttendanceStatus.PRESENT.value,
        )
        .scalar()
        or 0
    )
    yesterday_checkins = max(yday_checkins_count, yday_present_count)

    # Live gym occupancy
    cap_cfg = get_or_create_capacity_settings(db, gym_id)
    slot_data = get_slots_with_occupancy(db, gym_id, today)
    current_inside = slot_data["total_current_occupancy"]
    max_capacity = cap_cfg.default_slot_capacity or 50
    occupancy_pct = min(100, round((current_inside / max_capacity) * 100)) if max_capacity > 0 else 0
    crowd_status = "Low" if occupancy_pct < 50 else ("Moderate" if occupancy_pct < 85 else "High")

    # Monthly revenue chart (last 6 months)
    revenue_by_month: dict[str, Decimal] = {}
    month_labels: list[tuple[str, str]] = []
    cursor_year, cursor_month = today.year, today.month
    for _ in range(6):
        key = f"{cursor_year:04d}-{cursor_month:02d}"
        label = date(cursor_year, cursor_month, 1).strftime("%b %Y")
        month_labels.append((key, label))
        revenue_by_month[key] = Decimal("0.00")
        cursor_month -= 1
        if cursor_month == 0:
            cursor_month = 12
            cursor_year -= 1
    month_labels.reverse()

    for p in approved_payments:
        dt = (p.reviewed_at or p.submitted_at).date()
        key = f"{dt.year:04d}-{dt.month:02d}"
        if key in revenue_by_month:
            revenue_by_month[key] += p.amount

    revenue_chart = [
        {"month": label, "revenue": float(revenue_by_month[key])}
        for key, label in month_labels
    ]

    # Registrations by month (last 6 months)
    all_members = (
        db.query(MemberProfile)
        .options(joinedload(MemberProfile.user))
        .filter(MemberProfile.gym_id == gym_id)
        .order_by(MemberProfile.created_at.desc())
        .all()
    )
    this_month_regs = sum(1 for m in all_members if m.created_at.date() >= month_start)
    prev_month_regs = sum(
        1 for m in all_members if prev_month_start <= m.created_at.date() <= prev_month_end
    )
    member_growth_pct = (
        round(((this_month_regs - prev_month_regs) / prev_month_regs) * 100, 1)
        if prev_month_regs > 0
        else (round((this_month_regs / max(total_members, 1)) * 100, 1) if this_month_regs > 0 else 0.0)
    )

    reg_by_month = {key: 0 for key, _ in month_labels}
    for m in all_members:
        key = f"{m.created_at.year:04d}-{m.created_at.month:02d}"
        if key in reg_by_month:
            reg_by_month[key] += 1
    registration_chart = [
        {"month": label, "registrations": reg_by_month[key]}
        for key, label in month_labels
    ]

    # Attendance trend series for 7d / 30d / 90d / 1y
    days_back = {"7d": 7, "30d": 30, "90d": 90, "1y": 365}[period]
    start_range = today - timedelta(days=days_back - 1)
    att_rows = (
        db.query(AttendanceLog)
        .filter(AttendanceLog.gym_id == gym_id, AttendanceLog.attendance_date >= start_range)
        .all()
    )
    checkin_rows = (
        db.query(GymCheckin)
        .filter(GymCheckin.gym_id == gym_id, GymCheckin.checkin_date >= start_range)
        .all()
    )

    if period in {"7d", "30d"}:
        bucket_map: dict[date, dict] = {}
        for i in range(days_back):
            d = start_range + timedelta(days=i)
            bucket_map[d] = {"label": d.strftime("%d %b"), "present": 0, "leave": 0, "checkins": 0}
        for a in att_rows:
            if a.attendance_date in bucket_map:
                if a.status == AttendanceStatus.PRESENT.value:
                    bucket_map[a.attendance_date]["present"] += 1
                elif a.status == AttendanceStatus.LEAVE.value:
                    bucket_map[a.attendance_date]["leave"] += 1
        for c in checkin_rows:
            if c.checkin_date in bucket_map:
                bucket_map[c.checkin_date]["checkins"] += 1
        attendance_trend = list(bucket_map.values())
    else:
        # Monthly buckets for 90d / 1y
        bucket_count = 3 if period == "90d" else 12
        m_buckets: list[tuple[str, str]] = []
        cy, cm = today.year, today.month
        for _ in range(bucket_count):
            m_buckets.append((f"{cy:04d}-{cm:02d}", date(cy, cm, 1).strftime("%b %y")))
            cm -= 1
            if cm == 0:
                cm = 12
                cy -= 1
        m_buckets.reverse()
        m_map = {k: {"label": lbl, "present": 0, "leave": 0, "checkins": 0} for k, lbl in m_buckets}
        for a in att_rows:
            k = f"{a.attendance_date.year:04d}-{a.attendance_date.month:02d}"
            if k in m_map:
                if a.status == AttendanceStatus.PRESENT.value:
                    m_map[k]["present"] += 1
                elif a.status == AttendanceStatus.LEAVE.value:
                    m_map[k]["leave"] += 1
        for c in checkin_rows:
            k = f"{c.checkin_date.year:04d}-{c.checkin_date.month:02d}"
            if k in m_map:
                m_map[k]["checkins"] += 1
        attendance_trend = [m_map[k] for k, _ in m_buckets]

    # Payment status breakdown
    all_payments = (
        db.query(Payment)
        .options(joinedload(Payment.member).joinedload(MemberProfile.user))
        .filter(Payment.gym_id == gym_id)
        .order_by(Payment.submitted_at.desc())
        .all()
    )
    payment_status_counts = {
        PaymentStatus.APPROVED.value: 0,
        PaymentStatus.PENDING.value: 0,
        PaymentStatus.REJECTED.value: 0,
    }
    for p in all_payments:
        payment_status_counts[p.status] = payment_status_counts.get(p.status, 0) + 1

    payment_overview_chart = [
        {"name": "Approved", "value": payment_status_counts["approved"]},
        {"name": "Pending", "value": payment_status_counts["pending"]},
        {"name": "Rejected", "value": payment_status_counts["rejected"]},
    ]

    membership_breakdown_chart = [
        {"name": "Active", "value": active_members},
        {"name": "Inactive / Expired", "value": expired_memberships},
    ]

    recent_registrations = [
        {
            "id": m.id,
            "member_code": m.member_code,
            "full_name": m.user.full_name,
            "phone": m.user.phone,
            "fitness_goal": m.fitness_goal,
            "created_at": m.created_at,
        }
        for m in all_members[:5]
    ]

    expiry_cutoff = today + timedelta(days=7)
    upcoming_expiries_rows = (
        db.query(Subscription)
        .options(joinedload(Subscription.member).joinedload(MemberProfile.user))
        .filter(
            Subscription.gym_id == gym_id,
            Subscription.status == SubscriptionStatus.ACTIVE.value,
            Subscription.end_date >= today,
            Subscription.end_date <= expiry_cutoff,
        )
        .order_by(Subscription.end_date.asc())
        .all()
    )
    upcoming_expiries = [
        {
            "subscription_id": s.id,
            "member_id": s.member_id,
            "member_code": s.member.member_code,
            "member_name": s.member.user.full_name,
            "plan_name": s.plan_name_snapshot,
            "end_date": s.end_date,
            "days_remaining": (s.end_date - today).days if s.end_date else 0,
        }
        for s in upcoming_expiries_rows
    ]

    # Real activity timeline across modules
    recent_workouts = (
        db.query(DailyWorkout)
        .options(
            joinedload(DailyWorkout.member).joinedload(MemberProfile.user),
            joinedload(DailyWorkout.trainer).joinedload(TrainerProfile.user),
        )
        .filter(DailyWorkout.gym_id == gym_id)
        .order_by(DailyWorkout.created_at.desc())
        .limit(5)
        .all()
    )
    recent_checkins = (
        db.query(GymCheckin)
        .options(joinedload(GymCheckin.member).joinedload(MemberProfile.user))
        .filter(GymCheckin.gym_id == gym_id)
        .order_by(GymCheckin.checked_in_at.desc())
        .limit(5)
        .all()
    )
    activity_feed: list[dict] = []
    for m in all_members[:4]:
        activity_feed.append(
            {
                "type": "member",
                "title": f"New member joined: {m.user.full_name}",
                "subtitle": f"{m.member_code} · {m.fitness_goal or 'General Fitness'}",
                "timestamp": m.created_at.isoformat(),
                "link": f"/owner/members/{m.id}",
            }
        )
    for p in all_payments[:4]:
        activity_feed.append(
            {
                "type": "payment",
                "title": f"Payment {p.status}: {p.member.user.full_name}",
                "subtitle": f"{p.plan_name_snapshot} · ₹{p.amount} (UTR {p.utr_number})",
                "timestamp": (p.reviewed_at or p.submitted_at).isoformat(),
                "link": "/owner/payments",
            }
        )
    for w in recent_workouts:
        activity_feed.append(
            {
                "type": "workout",
                "title": f"Workout assigned to {w.member.user.full_name}",
                "subtitle": f"{w.title} by {w.trainer.user.full_name}",
                "timestamp": w.created_at.isoformat(),
                "link": "/owner/workouts",
            }
        )
    for c in recent_checkins:
        activity_feed.append(
            {
                "type": "attendance",
                "title": f"Gym check-in: {c.member.user.full_name}",
                "subtitle": f"{c.member.member_code} · {c.visit_type.replace('_', ' ')}",
                "timestamp": c.checked_in_at.isoformat(),
                "link": "/owner/attendance",
            }
        )
    activity_feed.sort(key=lambda item: item["timestamp"], reverse=True)

    return {
        "metrics": {
            "total_members": total_members,
            "active_members": active_members,
            "expired_memberships": expired_memberships,
            "total_trainers": total_trainers,
            "total_trainers_all": total_trainers_all,
            "pending_payments": pending_payments,
            "monthly_revenue": float(monthly_revenue),
            "previous_month_revenue": float(prev_month_revenue),
            "revenue_growth_pct": revenue_growth_pct,
            "member_growth_pct": member_growth_pct,
            "today_checkins": today_checkins,
            "yesterday_checkins": yesterday_checkins,
        },
        "live_occupancy": {
            "current_inside": current_inside,
            "max_capacity": max_capacity,
            "occupancy_pct": occupancy_pct,
            "available_capacity": max(max_capacity - current_inside, 0),
            "crowd_status": crowd_status,
        },
        "today_schedule": slot_data["slots"],
        "charts": {
            "monthly_revenue": revenue_chart,
            "registrations": registration_chart,
            "membership_status": membership_breakdown_chart,
            "payment_status": payment_overview_chart,
            "attendance_trend": attendance_trend,
        },
        "recent_registrations": recent_registrations,
        "upcoming_expiries": upcoming_expiries,
        "recent_activity": activity_feed[:10],
    }


@router.get("/members", response_model=list[MemberSummaryOut])
def list_members(
    search: str | None = Query(default=None),
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    gym_id = owner.gym_id
    sync_expired_subscriptions(db, gym_id)
    members = (
        db.query(MemberProfile)
        .options(joinedload(MemberProfile.user))
        .filter(MemberProfile.gym_id == gym_id)
        .order_by(MemberProfile.created_at.desc())
        .all()
    )

    if search:
        q = search.strip().lower()
        members = [
            m
            for m in members
            if q in m.user.full_name.lower()
            or q in (m.user.phone or "").lower()
            or q in m.member_code.lower()
            or q in m.user.email.lower()
        ]

    # Latest subscription & active trainer lookup
    subs = (
        db.query(Subscription)
        .filter(Subscription.gym_id == gym_id)
        .order_by(Subscription.created_at.desc())
        .all()
    )
    latest_sub_by_member: dict[int, Subscription] = {}
    for s in subs:
        if s.member_id not in latest_sub_by_member or (
            s.status == SubscriptionStatus.ACTIVE.value
            and latest_sub_by_member[s.member_id].status != SubscriptionStatus.ACTIVE.value
        ):
            latest_sub_by_member[s.member_id] = s

    trainer_links = (
        db.query(TrainerClient)
        .options(joinedload(TrainerClient.trainer).joinedload(TrainerProfile.user))
        .filter(
            TrainerClient.gym_id == gym_id,
            TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
        )
        .all()
    )
    trainer_by_member = {tc.member_id: tc.trainer.user.full_name for tc in trainer_links if tc.trainer and tc.trainer.user}

    result = []
    for m in members:
        sub = latest_sub_by_member.get(m.id)
        result.append(
            MemberSummaryOut(
                id=m.id,
                user_id=m.user_id,
                member_code=m.member_code,
                full_name=m.user.full_name,
                email=m.user.email,
                phone=m.user.phone,
                fitness_goal=m.fitness_goal,
                is_active=m.user.is_active,
                profile_photo_url=m.profile_photo_url,
                subscription_status=sub.status if sub else "none",
                plan_name=sub.plan_name_snapshot if sub else None,
                subscription_end_date=sub.end_date if sub else None,
                trainer_name=trainer_by_member.get(m.id),
                created_at=m.created_at,
            )
        )
    return result


@router.post("/members", response_model=MemberSummaryOut, status_code=status.HTTP_201_CREATED)
def create_member(
    payload: OwnerMemberCreate,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered")

    user = User(
        gym_id=owner.gym_id,
        email=email,
        full_name=payload.full_name.strip(),
        phone=payload.phone.strip(),
        password_hash=hash_password(payload.password),
        role=UserRole.MEMBER.value,
        is_active=True,
    )
    db.add(user)
    db.flush()

    member_code = _next_code(db, "GNX-M", MemberProfile, "member_code", owner.gym_id)
    profile = MemberProfile(
        gym_id=owner.gym_id,
        user_id=user.id,
        member_code=member_code,
        fitness_goal=payload.fitness_goal,
        gender=payload.gender,
        date_of_birth=payload.date_of_birth,
        height_cm=payload.height_cm,
        weight_kg=payload.weight_kg,
        emergency_contact=payload.emergency_contact,
        notes=payload.notes,
    )
    db.add(profile)
    record_audit_log(
        db=db,
        actor_user_id=owner.id,
        action="member_created",
        entity_type="member",
        details=f"Created member {member_code} ({email})",
        gym_id=owner.gym_id,
    )
    db.commit()
    db.refresh(profile)
    return MemberSummaryOut(
        id=profile.id,
        user_id=user.id,
        member_code=profile.member_code,
        full_name=user.full_name,
        email=user.email,
        phone=user.phone,
        fitness_goal=profile.fitness_goal,
        is_active=user.is_active,
        profile_photo_url=profile.profile_photo_url,
        subscription_status="none",
        plan_name=None,
        subscription_end_date=None,
        trainer_name=None,
        created_at=profile.created_at,
    )


@router.get("/members/{member_id}")
def get_member_details(
    member_id: int,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    member = (
        db.query(MemberProfile)
        .options(joinedload(MemberProfile.user))
        .filter(MemberProfile.id == member_id, MemberProfile.gym_id == owner.gym_id)
        .first()
    )
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")

    sync_expired_subscriptions(db, owner.gym_id)
    streaks = calculate_streaks(db, member)
    db.commit()

    subscriptions = (
        db.query(Subscription)
        .filter(Subscription.member_id == member.id)
        .order_by(Subscription.created_at.desc())
        .all()
    )
    payments = (
        db.query(Payment)
        .filter(Payment.member_id == member.id)
        .order_by(Payment.submitted_at.desc())
        .all()
    )
    trainer_links = (
        db.query(TrainerClient)
        .options(joinedload(TrainerClient.trainer).joinedload(TrainerProfile.user))
        .filter(TrainerClient.member_id == member.id)
        .order_by(TrainerClient.created_at.desc())
        .all()
    )
    attendance_logs = (
        db.query(AttendanceLog)
        .filter(AttendanceLog.member_id == member.id)
        .order_by(AttendanceLog.attendance_date.desc())
        .limit(45)
        .all()
    )
    workouts = (
        db.query(DailyWorkout)
        .options(
            joinedload(DailyWorkout.trainer).joinedload(TrainerProfile.user),
            joinedload(DailyWorkout.member).joinedload(MemberProfile.user),
            joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets),
        )
        .filter(DailyWorkout.member_id == member.id)
        .order_by(DailyWorkout.workout_date.desc())
        .limit(20)
        .all()
    )
    diet_plan_row = (
        db.query(AIFitnessPlan)
        .options(
            joinedload(AIFitnessPlan.member).joinedload(MemberProfile.user),
            joinedload(AIFitnessPlan.trainer).joinedload(TrainerProfile.user),
        )
        .filter(AIFitnessPlan.member_id == member.id)
        .order_by(AIFitnessPlan.version.desc())
        .first()
    )
    bookings = (
        db.query(SlotBooking)
        .options(joinedload(SlotBooking.slot))
        .filter(SlotBooking.member_id == member.id)
        .order_by(SlotBooking.booking_date.desc())
        .limit(20)
        .all()
    )

    return {
        "profile": {
            "id": member.id,
            "user_id": member.user_id,
            "member_code": member.member_code,
            "full_name": member.user.full_name,
            "email": member.user.email,
            "phone": member.user.phone,
            "is_active": member.user.is_active,
            "fitness_goal": member.fitness_goal,
            "gender": member.gender,
            "date_of_birth": member.date_of_birth,
            "height_cm": float(member.height_cm) if member.height_cm is not None else None,
            "weight_kg": float(member.weight_kg) if member.weight_kg is not None else None,
            "emergency_contact": member.emergency_contact,
            "notes": member.notes,
            "profile_photo_url": member.profile_photo_url,
            "created_at": member.created_at,
        },
        "attendance_summary": streaks,
        "subscriptions": [
            {
                "id": s.id,
                "plan_name": s.plan_name_snapshot,
                "duration_days": s.duration_days_snapshot,
                "amount": float(s.amount_snapshot),
                "start_date": s.start_date,
                "end_date": s.end_date,
                "status": s.status,
                "notes": s.notes,
                "created_at": s.created_at,
            }
            for s in subscriptions
        ],
        "payments": [
            {
                "id": p.id,
                "plan_name": p.plan_name_snapshot,
                "amount": float(p.amount),
                "utr_number": p.utr_number,
                "status": p.status,
                "receipt_number": p.receipt_number,
                "submitted_at": p.submitted_at,
                "reviewed_at": p.reviewed_at,
                "rejection_reason": p.rejection_reason,
            }
            for p in payments
        ],
        "trainer_connections": [
            {
                "id": tc.id,
                "trainer_id": tc.trainer_id,
                "trainer_name": tc.trainer.user.full_name if tc.trainer and tc.trainer.user else None,
                "specialization": tc.trainer.specialization if tc.trainer else None,
                "status": tc.status,
                "created_at": tc.created_at,
            }
            for tc in trainer_links
        ],
        "attendance_history": [
            {
                "id": a.id,
                "attendance_date": a.attendance_date,
                "status": a.status,
                "notes": a.notes,
            }
            for a in attendance_logs
        ],
        "workouts": [serialize_workout(w, db) for w in workouts],
        "diet_plan": serialize_fitmind_plan(diet_plan_row) if diet_plan_row else None,
        "bookings": [
            {
                "id": b.id,
                "slot_label": b.slot.label if b.slot else "",
                "booking_date": b.booking_date,
                "status": b.status,
            }
            for b in bookings
        ],
    }


@router.put("/members/{member_id}", response_model=MemberSummaryOut)
def update_member(
    member_id: int,
    payload: OwnerMemberUpdate,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    member = (
        db.query(MemberProfile)
        .options(joinedload(MemberProfile.user))
        .filter(MemberProfile.id == member_id, MemberProfile.gym_id == owner.gym_id)
        .first()
    )
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")

    if payload.full_name is not None:
        member.user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        member.user.phone = payload.phone.strip()
    if payload.is_active is not None:
        member.user.is_active = payload.is_active
        if not payload.is_active:
            member.user.token_version += 1
    for field in ("fitness_goal", "gender", "date_of_birth", "height_cm", "weight_kg", "emergency_contact", "notes"):
        val = getattr(payload, field)
        if val is not None:
            setattr(member, field, val)

    record_audit_log(
        db=db,
        actor_user_id=owner.id,
        action="member_updated",
        entity_type="member",
        entity_id=member.id,
        details=f"Updated member {member.member_code} (active={member.user.is_active})",
        gym_id=owner.gym_id,
    )
    db.commit()
    db.refresh(member)

    sub = (
        db.query(Subscription)
        .filter(Subscription.member_id == member.id)
        .order_by(Subscription.created_at.desc())
        .first()
    )
    return MemberSummaryOut(
        id=member.id,
        user_id=member.user_id,
        member_code=member.member_code,
        full_name=member.user.full_name,
        email=member.user.email,
        phone=member.user.phone,
        fitness_goal=member.fitness_goal,
        is_active=member.user.is_active,
        profile_photo_url=member.profile_photo_url,
        subscription_status=sub.status if sub else "none",
        plan_name=sub.plan_name_snapshot if sub else None,
        subscription_end_date=sub.end_date if sub else None,
        trainer_name=None,
        created_at=member.created_at,
    )


@router.get("/trainers", response_model=list[TrainerSummaryOut])
def list_trainers(
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    trainers = (
        db.query(TrainerProfile)
        .options(joinedload(TrainerProfile.user))
        .filter(TrainerProfile.gym_id == owner.gym_id)
        .order_by(TrainerProfile.created_at.desc())
        .all()
    )
    client_counts = dict(
        db.query(TrainerClient.trainer_id, func.count(TrainerClient.id))
        .filter(
            TrainerClient.gym_id == owner.gym_id,
            TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
        )
        .group_by(TrainerClient.trainer_id)
        .all()
    )

    return [
        TrainerSummaryOut(
            id=t.id,
            user_id=t.user_id,
            trainer_code=t.trainer_code,
            full_name=t.user.full_name,
            email=t.user.email,
            phone=t.user.phone,
            specialization=t.specialization,
            experience_years=t.experience_years,
            description=t.description,
            profile_photo_url=t.profile_photo_url,
            is_active=t.user.is_active,
            assigned_clients_count=client_counts.get(t.id, 0),
            created_at=t.created_at,
        )
        for t in trainers
    ]


@router.post("/trainers", response_model=TrainerSummaryOut, status_code=status.HTTP_201_CREATED)
def create_trainer(
    payload: OwnerTrainerCreate,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered")

    user = User(
        gym_id=owner.gym_id,
        email=email,
        full_name=payload.full_name.strip(),
        phone=payload.phone.strip(),
        password_hash=hash_password(payload.password),
        role=UserRole.TRAINER.value,
        is_active=True,
    )
    db.add(user)
    db.flush()

    trainer_code = _next_code(db, "GNX-T", TrainerProfile, "trainer_code", owner.gym_id)
    profile = TrainerProfile(
        gym_id=owner.gym_id,
        user_id=user.id,
        trainer_code=trainer_code,
        specialization=payload.specialization,
        experience_years=payload.experience_years,
        description=payload.description,
        profile_photo_url=payload.profile_photo_url,
    )
    db.add(profile)
    record_audit_log(
        db=db,
        actor_user_id=owner.id,
        action="trainer_created",
        entity_type="trainer",
        details=f"Created trainer {trainer_code} ({email})",
        gym_id=owner.gym_id,
    )
    db.commit()
    db.refresh(profile)
    return TrainerSummaryOut(
        id=profile.id,
        user_id=user.id,
        trainer_code=profile.trainer_code,
        full_name=user.full_name,
        email=user.email,
        phone=user.phone,
        specialization=profile.specialization,
        experience_years=profile.experience_years,
        description=profile.description,
        profile_photo_url=profile.profile_photo_url,
        is_active=user.is_active,
        assigned_clients_count=0,
        created_at=profile.created_at,
    )


@router.get("/trainers/{trainer_id}")
def get_trainer_details(
    trainer_id: int,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    trainer = (
        db.query(TrainerProfile)
        .options(joinedload(TrainerProfile.user))
        .filter(TrainerProfile.id == trainer_id, TrainerProfile.gym_id == owner.gym_id)
        .first()
    )
    if not trainer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trainer not found")

    connections = (
        db.query(TrainerClient)
        .options(joinedload(TrainerClient.member).joinedload(MemberProfile.user))
        .filter(
            TrainerClient.trainer_id == trainer.id,
            TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
        )
        .all()
    )
    workouts = (
        db.query(DailyWorkout)
        .options(
            joinedload(DailyWorkout.member).joinedload(MemberProfile.user),
            joinedload(DailyWorkout.trainer).joinedload(TrainerProfile.user),
            joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets),
        )
        .filter(DailyWorkout.trainer_id == trainer.id)
        .order_by(DailyWorkout.workout_date.desc())
        .limit(20)
        .all()
    )
    slots = (
        db.query(GymTimeSlot)
        .filter(GymTimeSlot.trainer_id == trainer.id, GymTimeSlot.is_active.is_(True))
        .order_by(GymTimeSlot.start_time.asc())
        .all()
    )
    total_w = (
        db.query(func.count(DailyWorkout.id))
        .filter(DailyWorkout.trainer_id == trainer.id, DailyWorkout.is_rest_day.is_(False))
        .scalar()
        or 0
    )
    done_w = (
        db.query(func.count(DailyWorkout.id))
        .filter(
            DailyWorkout.trainer_id == trainer.id,
            DailyWorkout.is_rest_day.is_(False),
            DailyWorkout.status.in_([WorkoutStatus.COMPLETED.value, WorkoutStatus.VERIFIED.value]),
        )
        .scalar()
        or 0
    )
    return {
        "trainer": {
            "id": trainer.id,
            "trainer_code": trainer.trainer_code,
            "full_name": trainer.user.full_name,
            "email": trainer.user.email,
            "phone": trainer.user.phone,
            "specialization": trainer.specialization,
            "experience_years": trainer.experience_years,
            "description": trainer.description,
            "profile_photo_url": trainer.profile_photo_url,
            "is_active": trainer.user.is_active,
            "created_at": trainer.created_at,
        },
        "clients": [
            {
                "member_id": c.member_id,
                "member_code": c.member.member_code,
                "full_name": c.member.user.full_name,
                "fitness_goal": c.member.fitness_goal,
                "connected_at": c.responded_at or c.created_at,
            }
            for c in connections
        ],
        "workouts": [serialize_workout(w, db) for w in workouts],
        "slots": [
            {
                "id": s.id,
                "label": s.label,
                "start_time": s.start_time,
                "end_time": s.end_time,
                "max_capacity": s.max_capacity,
                "slot_type": s.slot_type,
            }
            for s in slots
        ],
        "performance": {
            "active_clients": len(connections),
            "total_workouts": total_w,
            "completed_workouts": done_w,
            "completion_rate": round((done_w / total_w) * 100, 1) if total_w > 0 else 0.0,
        },
    }


@router.put("/trainers/{trainer_id}", response_model=TrainerSummaryOut)
def update_trainer(
    trainer_id: int,
    payload: OwnerTrainerUpdate,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    trainer = (
        db.query(TrainerProfile)
        .options(joinedload(TrainerProfile.user))
        .filter(TrainerProfile.id == trainer_id, TrainerProfile.gym_id == owner.gym_id)
        .first()
    )
    if not trainer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trainer not found")

    if payload.full_name is not None:
        trainer.user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        trainer.user.phone = payload.phone.strip()
    if payload.is_active is not None:
        trainer.user.is_active = payload.is_active
        if not payload.is_active:
            trainer.user.token_version += 1
    for field in ("specialization", "experience_years", "description", "profile_photo_url"):
        val = getattr(payload, field)
        if val is not None:
            setattr(trainer, field, val)

    db.commit()
    db.refresh(trainer)
    count = (
        db.query(func.count(TrainerClient.id))
        .filter(
            TrainerClient.trainer_id == trainer.id,
            TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
        )
        .scalar()
        or 0
    )
    return TrainerSummaryOut(
        id=trainer.id,
        user_id=trainer.user_id,
        trainer_code=trainer.trainer_code,
        full_name=trainer.user.full_name,
        email=trainer.user.email,
        phone=trainer.user.phone,
        specialization=trainer.specialization,
        experience_years=trainer.experience_years,
        description=trainer.description,
        profile_photo_url=trainer.profile_photo_url,
        is_active=trainer.user.is_active,
        assigned_clients_count=count,
        created_at=trainer.created_at,
    )


@router.get("/plans", response_model=list[PlanOut])
def owner_list_plans(owner: User = Depends(get_current_owner), db: Session = Depends(get_db)):
    sync_expired_subscriptions(db, owner.gym_id)
    plans = (
        db.query(MembershipPlan)
        .filter(MembershipPlan.gym_id == owner.gym_id)
        .order_by(MembershipPlan.duration_days.asc())
        .all()
    )
    counts = dict(
        db.query(Subscription.plan_id, func.count(Subscription.id))
        .filter(
            Subscription.gym_id == owner.gym_id,
            Subscription.status == SubscriptionStatus.ACTIVE.value,
        )
        .group_by(Subscription.plan_id)
        .all()
    )
    return [
        PlanOut(
            id=p.id,
            name=p.name,
            duration_days=p.duration_days,
            amount=p.amount,
            description=p.description,
            benefits=p.benefits,
            is_active=p.is_active,
            active_subscriptions_count=counts.get(p.id, 0),
            created_at=p.created_at,
        )
        for p in plans
    ]


@router.get("/plans/{plan_id}/subscribers")
def owner_plan_subscribers(
    plan_id: int,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    plan = db.query(MembershipPlan).filter(MembershipPlan.id == plan_id, MembershipPlan.gym_id == owner.gym_id).first()
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found")
    subs = (
        db.query(Subscription)
        .options(joinedload(Subscription.member).joinedload(MemberProfile.user))
        .filter(Subscription.gym_id == owner.gym_id, Subscription.plan_id == plan.id)
        .order_by(Subscription.created_at.desc())
        .all()
    )
    return [
        {
            "subscription_id": s.id,
            "member_id": s.member_id,
            "member_code": s.member.member_code,
            "member_name": s.member.user.full_name,
            "start_date": s.start_date,
            "end_date": s.end_date,
            "status": s.status,
            "amount": float(s.amount_snapshot),
        }
        for s in subs
    ]


@router.post("/plans", response_model=PlanOut, status_code=status.HTTP_201_CREATED)
def owner_create_plan(
    payload: PlanCreate,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    plan = MembershipPlan(
        gym_id=owner.gym_id,
        name=payload.name.strip(),
        duration_days=payload.duration_days,
        amount=payload.amount,
        description=payload.description,
        benefits=payload.benefits,
        is_active=payload.is_active,
    )
    db.add(plan)
    db.commit()
    db.refresh(plan)
    return plan


@router.put("/plans/{plan_id}", response_model=PlanOut)
def owner_update_plan(
    plan_id: int,
    payload: PlanUpdate,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    plan = (
        db.query(MembershipPlan)
        .filter(MembershipPlan.id == plan_id, MembershipPlan.gym_id == owner.gym_id)
        .first()
    )
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found")

    for field in ("name", "duration_days", "amount", "description", "benefits", "is_active"):
        val = getattr(payload, field)
        if val is not None:
            setattr(plan, field, val.strip() if isinstance(val, str) else val)

    db.commit()
    db.refresh(plan)
    return plan


@router.get("/payments", response_model=list[PaymentAdminOut])
def owner_list_payments(
    status_filter: str | None = Query(default=None),
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    query = (
        db.query(Payment)
        .options(joinedload(Payment.member).joinedload(MemberProfile.user))
        .filter(Payment.gym_id == owner.gym_id)
    )
    if status_filter:
        query = query.filter(Payment.status == status_filter)
    payments = query.order_by(Payment.submitted_at.desc()).all()

    return [
        PaymentAdminOut(
            id=p.id,
            member_id=p.member_id,
            member_code=p.member.member_code,
            member_name=p.member.user.full_name,
            member_phone=p.member.user.phone,
            plan_id=p.plan_id,
            plan_name=p.plan_name_snapshot,
            duration_days=p.duration_days_snapshot,
            amount=p.amount,
            utr_number=p.utr_number,
            payment_method=p.payment_method,
            status=p.status,
            receipt_number=p.receipt_number,
            submitted_at=p.submitted_at,
            reviewed_at=p.reviewed_at,
            rejection_reason=p.rejection_reason,
            notes=p.notes,
        )
        for p in payments
    ]


@router.patch("/payments/{payment_id}/approve")
def owner_approve_payment(
    payment_id: int,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    payment, subscription = approve_payment(db, payment_id, owner)
    return {
        "message": "Payment approved and subscription activated",
        "payment_id": payment.id,
        "receipt_number": payment.receipt_number,
        "subscription_id": subscription.id,
        "subscription_start_date": subscription.start_date,
        "subscription_end_date": subscription.end_date,
    }


@router.patch("/payments/{payment_id}/reject")
def owner_reject_payment(
    payment_id: int,
    payload: PaymentRejectRequest,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    payment = reject_payment(db, payment_id, owner, payload.reason)
    return {
        "message": "Payment rejected",
        "payment_id": payment.id,
        "status": payment.status,
        "rejection_reason": payment.rejection_reason,
    }


@router.get("/subscriptions", response_model=list[SubscriptionAdminOut])
def owner_list_subscriptions(
    status_filter: str | None = Query(default=None),
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    sync_expired_subscriptions(db, owner.gym_id)
    query = (
        db.query(Subscription)
        .options(joinedload(Subscription.member).joinedload(MemberProfile.user))
        .filter(Subscription.gym_id == owner.gym_id)
    )
    if status_filter:
        query = query.filter(Subscription.status == status_filter)
    subs = query.order_by(Subscription.created_at.desc()).all()

    return [
        SubscriptionAdminOut(
            id=s.id,
            member_id=s.member_id,
            member_code=s.member.member_code,
            member_name=s.member.user.full_name,
            plan_name=s.plan_name_snapshot,
            duration_days=s.duration_days_snapshot,
            amount=s.amount_snapshot,
            start_date=s.start_date,
            end_date=s.end_date,
            status=s.status,
            payment_id=s.payment_id,
            notes=s.notes,
            created_at=s.created_at,
        )
        for s in subs
    ]


@router.patch("/subscriptions/{subscription_id}/correct")
def owner_correct_subscription(
    subscription_id: int,
    payload: SubscriptionCorrectionRequest,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    sub = (
        db.query(Subscription)
        .filter(Subscription.id == subscription_id, Subscription.gym_id == owner.gym_id)
        .first()
    )
    if not sub:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subscription not found")

    old_state = f"{sub.status} ({sub.start_date} -> {sub.end_date})"
    sub.status = payload.status
    if payload.start_date is not None:
        sub.start_date = payload.start_date
    if payload.end_date is not None:
        sub.end_date = payload.end_date
    sub.notes = payload.notes

    record_audit_log(
        db=db,
        actor_user_id=owner.id,
        action="subscription_manual_correction",
        entity_type="subscription",
        entity_id=sub.id,
        details=f"Changed from {old_state} to {sub.status} ({sub.start_date} -> {sub.end_date}). Reason: {payload.notes}",
        gym_id=owner.gym_id,
    )
    db.commit()
    return {"message": "Subscription updated with audit record", "id": sub.id}


@router.get("/attendance")
def owner_attendance_overview(
    target_date: date | None = Query(default=None),
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    tz_name = get_gym_timezone(db, owner.gym_id)
    today = gym_today(tz_name)
    chosen_date = target_date or today

    members = (
        db.query(MemberProfile)
        .options(joinedload(MemberProfile.user))
        .filter(MemberProfile.gym_id == owner.gym_id)
        .all()
    )
    for m in members:
        sync_member_past_attendance(db, m, today=today)
    db.commit()

    logs = (
        db.query(AttendanceLog)
        .filter(AttendanceLog.gym_id == owner.gym_id, AttendanceLog.attendance_date == chosen_date)
        .all()
    )
    log_by_member = {l.member_id: l for l in logs}

    checkins = (
        db.query(GymCheckin)
        .options(joinedload(GymCheckin.member).joinedload(MemberProfile.user), joinedload(GymCheckin.slot))
        .filter(GymCheckin.gym_id == owner.gym_id, GymCheckin.checkin_date == chosen_date)
        .order_by(GymCheckin.checked_in_at.desc())
        .all()
    )
    checkin_by_member: dict[int, GymCheckin] = {}
    for c in checkins:
        if c.member_id not in checkin_by_member:
            checkin_by_member[c.member_id] = c

    rows = []
    counts = {
        AttendanceStatus.PRESENT.value: 0,
        AttendanceStatus.LEAVE.value: 0,
        AttendanceStatus.REST_DAY.value: 0,
        AttendanceStatus.UNSCHEDULED.value: 0,
    }
    for m in members:
        log = log_by_member.get(m.id)
        ck = checkin_by_member.get(m.id)
        st = log.status if log else AttendanceStatus.UNSCHEDULED.value
        counts[st] = counts.get(st, 0) + 1
        duration_minutes = None
        if ck and ck.checked_in_at and ck.checked_out_at:
            duration_minutes = max(0, int((ck.checked_out_at - ck.checked_in_at).total_seconds() // 60))
        rows.append(
            {
                "member_id": m.id,
                "member_code": m.member_code,
                "member_name": m.user.full_name,
                "phone": m.user.phone,
                "date": chosen_date,
                "status": st,
                "notes": log.notes if log else None,
                "checked_in_at": ck.checked_in_at if ck else None,
                "checked_out_at": ck.checked_out_at if ck else None,
                "duration_minutes": duration_minutes,
                "checkin_method": ck.checkin_method if ck else None,
            }
        )

    currently_inside = sum(1 for c in checkins if c.checked_out_at is None)
    checked_out_count = sum(1 for c in checkins if c.checked_out_at is not None)

    return {
        "date": chosen_date,
        "summary": counts,
        "checkin_summary": {
            "total_checkins": len(checkins),
            "checked_out": checked_out_count,
            "currently_inside": currently_inside,
        },
        "checkins": [
            {
                "id": c.id,
                "member_id": c.member_id,
                "member_code": c.member.member_code,
                "member_name": c.member.user.full_name,
                "slot_label": c.slot.label if c.slot else "Walk-in",
                "checkin_method": c.checkin_method,
                "visit_type": c.visit_type,
                "checked_in_at": c.checked_in_at,
                "checked_out_at": c.checked_out_at,
                "duration_minutes": (
                    max(0, int((c.checked_out_at - c.checked_in_at).total_seconds() // 60))
                    if c.checked_out_at
                    else None
                ),
            }
            for c in checkins
        ],
        "records": rows,
    }


@router.get("/reports")
def owner_reports(
    export: str | None = Query(default=None),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    gym_id = owner.gym_id
    sync_expired_subscriptions(db, gym_id)
    tz_name = get_gym_timezone(db, gym_id)
    today = gym_today(tz_name)

    payments = (
        db.query(Payment)
        .options(joinedload(Payment.member).joinedload(MemberProfile.user))
        .filter(Payment.gym_id == gym_id)
        .order_by(Payment.submitted_at.desc())
        .all()
    )
    if date_from:
        payments = [p for p in payments if p.submitted_at.date() >= date_from]
    if date_to:
        payments = [p for p in payments if p.submitted_at.date() <= date_to]

    approved = [p for p in payments if p.status == PaymentStatus.APPROVED.value]
    total_revenue = sum((p.amount for p in approved), Decimal("0.00"))
    pending_amount = sum(
        (p.amount for p in payments if p.status == PaymentStatus.PENDING.value), Decimal("0.00")
    )

    expiring_subs = (
        db.query(Subscription)
        .options(joinedload(Subscription.member).joinedload(MemberProfile.user))
        .filter(
            Subscription.gym_id == gym_id,
            Subscription.end_date <= today + timedelta(days=14),
        )
        .order_by(Subscription.end_date.asc())
        .all()
    )

    trainer_counts = (
        db.query(TrainerProfile)
        .options(joinedload(TrainerProfile.user))
        .filter(TrainerProfile.gym_id == gym_id)
        .all()
    )
    accepted_counts = dict(
        db.query(TrainerClient.trainer_id, func.count(TrainerClient.id))
        .filter(
            TrainerClient.gym_id == gym_id,
            TrainerClient.status == TrainerClientStatus.ACCEPTED.value,
        )
        .group_by(TrainerClient.trainer_id)
        .all()
    )
    trainer_workout_totals = dict(
        db.query(DailyWorkout.trainer_id, func.count(DailyWorkout.id))
        .filter(DailyWorkout.gym_id == gym_id, DailyWorkout.is_rest_day.is_(False))
        .group_by(DailyWorkout.trainer_id)
        .all()
    )
    trainer_workout_done = dict(
        db.query(DailyWorkout.trainer_id, func.count(DailyWorkout.id))
        .filter(
            DailyWorkout.gym_id == gym_id,
            DailyWorkout.is_rest_day.is_(False),
            DailyWorkout.status.in_([WorkoutStatus.COMPLETED.value, WorkoutStatus.VERIFIED.value]),
        )
        .group_by(DailyWorkout.trainer_id)
        .all()
    )

    slot_data = get_slots_with_occupancy(db, gym_id, today)

    # Attendance trend over last 14 days
    start_14 = today - timedelta(days=13)
    att_rows = (
        db.query(AttendanceLog)
        .filter(AttendanceLog.gym_id == gym_id, AttendanceLog.attendance_date >= start_14)
        .all()
    )
    att_by_day: dict[date, dict] = {
        start_14 + timedelta(days=i): {
            "date": (start_14 + timedelta(days=i)).strftime("%d %b"),
            "present": 0,
            "leave": 0,
            "rest_day": 0,
        }
        for i in range(14)
    }
    for a in att_rows:
        if a.attendance_date in att_by_day and a.status in att_by_day[a.attendance_date]:
            att_by_day[a.attendance_date][a.status] += 1

    if export == "payments_csv":
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow(["Receipt", "Member Code", "Member Name", "Plan", "Amount", "UTR", "Status", "Submitted At"])
        for p in payments:
            writer.writerow(
                [
                    p.receipt_number or "-",
                    p.member.member_code,
                    p.member.user.full_name,
                    p.plan_name_snapshot,
                    str(p.amount),
                    p.utr_number,
                    p.status,
                    p.submitted_at.isoformat(),
                ]
            )
        return Response(
            content=buffer.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=gymnex-payments-report.csv"},
        )

    return {
        "payment_summary": {
            "total_approved_revenue": float(total_revenue),
            "pending_verification_amount": float(pending_amount),
            "approved_count": len(approved),
            "pending_count": sum(1 for p in payments if p.status == PaymentStatus.PENDING.value),
            "rejected_count": sum(1 for p in payments if p.status == PaymentStatus.REJECTED.value),
        },
        "expiring_or_expired_subscriptions": [
            {
                "member_code": s.member.member_code,
                "member_name": s.member.user.full_name,
                "plan_name": s.plan_name_snapshot,
                "end_date": s.end_date,
                "status": s.status,
            }
            for s in expiring_subs
        ],
        "trainer_client_counts": [
            {
                "trainer_code": t.trainer_code,
                "trainer_name": t.user.full_name,
                "specialization": t.specialization,
                "active_clients": accepted_counts.get(t.id, 0),
                "assigned_workouts": trainer_workout_totals.get(t.id, 0),
                "completed_workouts": trainer_workout_done.get(t.id, 0),
            }
            for t in trainer_counts
        ],
        "attendance_trends": list(att_by_day.values()),
        "slot_utilization": slot_data["slots"],
    }


@router.get("/exercises")
def owner_list_exercises(owner: User = Depends(get_current_owner), db: Session = Depends(get_db)):
    exercises = (
        db.query(Exercise)
        .filter(Exercise.gym_id == owner.gym_id, Exercise.is_archived.is_(False))
        .order_by(Exercise.is_global.desc(), Exercise.name.asc())
        .all()
    )
    return [
        {
            "id": ex.id,
            "name": ex.name,
            "muscle_group": ex.muscle_group,
            "equipment": ex.equipment,
            "difficulty": ex.difficulty,
            "instructions": ex.instructions,
            "default_sets": ex.default_sets,
            "default_reps": ex.default_reps,
            "default_rest_seconds": ex.default_rest_seconds,
            "media_url": ex.media_url,
            "is_global": ex.is_global,
        }
        for ex in exercises
    ]


@router.get("/workouts")
def owner_list_workouts(
    status_filter: str | None = Query(default=None),
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    query = (
        db.query(DailyWorkout)
        .options(
            joinedload(DailyWorkout.member).joinedload(MemberProfile.user),
            joinedload(DailyWorkout.trainer).joinedload(TrainerProfile.user),
            joinedload(DailyWorkout.exercises).joinedload(WorkoutExercise.sets),
        )
        .filter(DailyWorkout.gym_id == owner.gym_id)
    )
    if status_filter:
        query = query.filter(DailyWorkout.status == status_filter)
    workouts = query.order_by(DailyWorkout.workout_date.desc()).limit(60).all()
    templates = (
        db.query(WorkoutTemplate)
        .options(joinedload(WorkoutTemplate.exercises).joinedload(WorkoutTemplateExercise.exercise))
        .filter(WorkoutTemplate.gym_id == owner.gym_id)
        .order_by(WorkoutTemplate.created_at.desc())
        .all()
    )
    return {
        "workouts": [serialize_workout(w, db) for w in workouts],
        "templates": [
            {
                "id": t.id,
                "title": t.title,
                "description": t.description,
                "target_muscle_group": t.target_muscle_group,
                "exercises_count": len(t.exercises),
            }
            for t in templates
        ],
    }


@router.get("/diet-plans")
def owner_list_diet_plans(owner: User = Depends(get_current_owner), db: Session = Depends(get_db)):
    plans = (
        db.query(AIFitnessPlan)
        .options(
            joinedload(AIFitnessPlan.member).joinedload(MemberProfile.user),
            joinedload(AIFitnessPlan.trainer).joinedload(TrainerProfile.user),
        )
        .filter(AIFitnessPlan.gym_id == owner.gym_id)
        .order_by(AIFitnessPlan.created_at.desc())
        .limit(60)
        .all()
    )
    return [serialize_fitmind_plan(p) for p in plans]


@router.post("/diet-plans", status_code=status.HTTP_201_CREATED)
def owner_create_diet_plan(
    payload: DietPlanCreateRequest,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    member = (
        db.query(MemberProfile)
        .options(joinedload(MemberProfile.user))
        .filter(MemberProfile.id == payload.member_id, MemberProfile.gym_id == owner.gym_id)
        .first()
    )
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")

    latest_ver = (
        db.query(func.max(AIFitnessPlan.version))
        .filter(AIFitnessPlan.member_id == member.id)
        .scalar()
        or 0
    )
    # Supersede older active plans
    (
        db.query(AIFitnessPlan)
        .filter(AIFitnessPlan.member_id == member.id, AIFitnessPlan.status == AIPlanStatus.ACTIVE.value)
        .update({"status": AIPlanStatus.SUPERSEDED.value})
    )

    trainer_link = (
        db.query(TrainerClient)
        .filter(TrainerClient.member_id == member.id, TrainerClient.status == TrainerClientStatus.ACCEPTED.value)
        .first()
    )
    diet_payload = {
        "diet_preference": payload.diet_preference,
        "budget": "Moderate",
        "allergies_noted": "None",
        "daily_calories": payload.daily_calorie_target,
        "protein_target_g": payload.protein_target_g,
        "meals": [m.model_dump() for m in payload.meals],
        "disclaimer": DIET_DISCLAIMER,
    }
    plan = AIFitnessPlan(
        gym_id=owner.gym_id,
        member_id=member.id,
        trainer_id=trainer_link.trainer_id if trainer_link else None,
        version=latest_ver + 1,
        status=AIPlanStatus.ACTIVE.value,
        title=payload.title.strip(),
        goal_summary=payload.goal_summary or f"Structured nutrition plan ({payload.diet_preference})",
        daily_calorie_target=payload.daily_calorie_target,
        protein_target_g=payload.protein_target_g,
        carbs_target_g=payload.carbs_target_g,
        fats_target_g=payload.fats_target_g,
        workout_split_json=json.dumps([]),
        diet_plan_json=json.dumps(diet_payload),
        daily_routine_json=json.dumps(
            {
                "preferred_workout_time": "Morning",
                "target_sleep_hours": 7.5,
                "hydration_liters": 3.0,
                "daily_steps_target": 8000,
            }
        ),
        progress_milestones_json=json.dumps([]),
        trainer_notes=payload.notes,
        member_accepted_at=utc_now(),
    )
    db.add(plan)
    create_notification(
        db=db,
        user_id=member.user_id,
        title="New Diet Plan Assigned",
        message=f"'{plan.title}' ({payload.daily_calorie_target} kcal) is now active on your account.",
        category="workout",
        link="/member/fitmind",
        gym_id=owner.gym_id,
    )
    db.commit()
    db.refresh(plan)
    plan_loaded = (
        db.query(AIFitnessPlan)
        .options(
            joinedload(AIFitnessPlan.member).joinedload(MemberProfile.user),
            joinedload(AIFitnessPlan.trainer).joinedload(TrainerProfile.user),
        )
        .filter(AIFitnessPlan.id == plan.id)
        .first()
    )
    return serialize_fitmind_plan(plan_loaded)


@router.get("/settings", response_model=GymSettingsOut)
def owner_get_settings(owner: User = Depends(get_current_owner), db: Session = Depends(get_db)):
    gym = db.query(GymSettings).filter(GymSettings.id == owner.gym_id).first()
    if not gym:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gym settings not found")
    return gym


@router.put("/settings", response_model=GymSettingsOut)
def owner_update_settings(
    payload: GymSettingsUpdate,
    owner: User = Depends(get_current_owner),
    db: Session = Depends(get_db),
):
    gym = db.query(GymSettings).filter(GymSettings.id == owner.gym_id).first()
    if not gym:
        gym = GymSettings(id=owner.gym_id)
        db.add(gym)

    for field, value in payload.model_dump().items():
        setattr(gym, field, value)

    record_audit_log(
        db=db,
        actor_user_id=owner.id,
        action="gym_settings_updated",
        entity_type="gym_settings",
        entity_id=gym.id,
        details=f"Updated gym settings ({gym.gym_name}, UPI={gym.upi_id})",
        gym_id=owner.gym_id,
    )
    db.commit()
    db.refresh(gym)
    return gym
