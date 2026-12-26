from datetime import timedelta
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.constants import PaymentStatus, SubscriptionStatus
from app.models.membership import MembershipPlan, Payment, Subscription
from app.models.profiles import MemberProfile
from app.models.user import GymSettings, User
from app.services.audit_service import record_audit_log
from app.services.notification_service import create_notification, notify_owners
from app.utils.time import gym_today, utc_now


def submit_member_payment(
    db: Session,
    member: MemberProfile,
    plan_id: int,
    utr_number: str,
    notes: str | None = None,
) -> Payment:
    cleaned_utr = utr_number.strip().upper()
    if len(cleaned_utr) < 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a valid UTR / UPI transaction reference number",
        )

    plan = (
        db.query(MembershipPlan)
        .filter(
            MembershipPlan.id == plan_id,
            MembershipPlan.gym_id == member.gym_id,
            MembershipPlan.is_active.is_(True),
        )
        .first()
    )
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected membership plan not found")

    existing_utr = db.query(Payment).filter(Payment.utr_number == cleaned_utr).first()
    if existing_utr:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This UTR reference number has already been submitted",
        )

    payment = Payment(
        gym_id=member.gym_id,
        member_id=member.id,
        plan_id=plan.id,
        plan_name_snapshot=plan.name,
        duration_days_snapshot=plan.duration_days,
        amount=plan.amount,
        utr_number=cleaned_utr,
        payment_method="GPAY_UPI",
        status=PaymentStatus.PENDING.value,
        notes=notes,
    )
    db.add(payment)
    db.flush()

    notify_owners(
        db=db,
        gym_id=member.gym_id,
        title="New Payment Pending Verification",
        message=f"{member.user.full_name} ({member.member_code}) submitted UTR {cleaned_utr} for {plan.name} (₹{plan.amount}).",
        category="payment",
        link="/owner/payments",
    )
    db.commit()
    db.refresh(payment)
    return payment


def approve_payment(db: Session, payment_id: int, owner_user: User) -> tuple[Payment, Subscription]:
    payment = (
        db.query(Payment)
        .filter(Payment.id == payment_id, Payment.gym_id == owner_user.gym_id)
        .first()
    )
    if not payment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment record not found")
    if payment.status != PaymentStatus.PENDING.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Payment is already {payment.status}",
        )

    settings = db.query(GymSettings).filter(GymSettings.id == owner_user.gym_id).first()
    tz_name = settings.timezone if settings else "Asia/Kolkata"
    today = gym_today(tz_name)
    now = utc_now()

    # Check existing active subscriptions to extend seamlessly or expire outdated ones
    active_subs = (
        db.query(Subscription)
        .filter(
            Subscription.member_id == payment.member_id,
            Subscription.status == SubscriptionStatus.ACTIVE.value,
        )
        .order_by(Subscription.end_date.desc())
        .all()
    )

    start_date = today
    for sub in active_subs:
        if sub.end_date and sub.end_date < today:
            sub.status = SubscriptionStatus.EXPIRED.value
        elif sub.end_date and sub.end_date >= today:
            candidate_start = sub.end_date + timedelta(days=1)
            if candidate_start > start_date:
                start_date = candidate_start

    end_date = start_date + timedelta(days=payment.duration_days_snapshot)
    receipt_number = f"GNX-RCP-{today.year}-{payment.id:05d}"

    payment.status = PaymentStatus.APPROVED.value
    payment.reviewed_at = now
    payment.reviewed_by_user_id = owner_user.id
    payment.receipt_number = receipt_number

    subscription = Subscription(
        gym_id=payment.gym_id,
        member_id=payment.member_id,
        plan_id=payment.plan_id,
        plan_name_snapshot=payment.plan_name_snapshot,
        duration_days_snapshot=payment.duration_days_snapshot,
        amount_snapshot=payment.amount,
        start_date=start_date,
        end_date=end_date,
        status=SubscriptionStatus.ACTIVE.value,
        payment_id=payment.id,
        notes=f"Activated from approved UTR {payment.utr_number}",
    )
    db.add(subscription)
    db.flush()

    member = db.query(MemberProfile).filter(MemberProfile.id == payment.member_id).first()
    if member:
        create_notification(
            db=db,
            user_id=member.user_id,
            title="Membership Payment Approved",
            message=f"Your payment ({payment.utr_number}) for {payment.plan_name_snapshot} is approved. Valid until {end_date.isoformat()}.",
            category="payment",
            link="/member/membership",
            gym_id=payment.gym_id,
        )

    record_audit_log(
        db=db,
        actor_user_id=owner_user.id,
        action="payment_approved",
        entity_type="payment",
        entity_id=payment.id,
        details=f"Approved UTR {payment.utr_number}; activated subscription #{subscription.id} ({start_date} to {end_date})",
        gym_id=payment.gym_id,
    )

    db.commit()
    db.refresh(payment)
    db.refresh(subscription)
    return payment, subscription


def reject_payment(db: Session, payment_id: int, owner_user: User, reason: str) -> Payment:
    payment = (
        db.query(Payment)
        .filter(Payment.id == payment_id, Payment.gym_id == owner_user.gym_id)
        .first()
    )
    if not payment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment record not found")
    if payment.status != PaymentStatus.PENDING.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Payment is already {payment.status}",
        )

    payment.status = PaymentStatus.REJECTED.value
    payment.reviewed_at = utc_now()
    payment.reviewed_by_user_id = owner_user.id
    payment.rejection_reason = reason.strip()

    member = db.query(MemberProfile).filter(MemberProfile.id == payment.member_id).first()
    if member:
        create_notification(
            db=db,
            user_id=member.user_id,
            title="Payment Verification Rejected",
            message=f"Your payment ({payment.utr_number}) was rejected: {payment.rejection_reason}",
            category="payment",
            link="/member/payments",
            gym_id=payment.gym_id,
        )

    record_audit_log(
        db=db,
        actor_user_id=owner_user.id,
        action="payment_rejected",
        entity_type="payment",
        entity_id=payment.id,
        details=f"Rejected UTR {payment.utr_number}: {payment.rejection_reason}",
        gym_id=payment.gym_id,
    )

    db.commit()
    db.refresh(payment)
    return payment


def sync_expired_subscriptions(db: Session, gym_id: int) -> None:
    settings = db.query(GymSettings).filter(GymSettings.id == gym_id).first()
    today = gym_today(settings.timezone if settings else "Asia/Kolkata")
    expired = (
        db.query(Subscription)
        .filter(
            Subscription.gym_id == gym_id,
            Subscription.status == SubscriptionStatus.ACTIVE.value,
            Subscription.end_date < today,
        )
        .all()
    )
    if expired:
        for sub in expired:
            sub.status = SubscriptionStatus.EXPIRED.value
        db.commit()
