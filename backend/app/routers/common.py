from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session, joinedload

from app.core.constants import TrainerClientStatus, UserRole
from app.database.session import get_db
from app.dependencies.auth import get_current_user
from app.models.membership import MembershipPlan
from app.models.profiles import MemberProfile, TrainerClient, TrainerProfile
from app.models.user import GymSettings, Notification, User
from app.models.workout import Exercise
from app.schemas.common import GymSettingsOut, NotificationOut, UploadResponse
from app.schemas.owner import PlanOut
from app.utils.uploads import save_uploaded_file

router = APIRouter(tags=["Common"])


@router.get("/gym-profile", response_model=GymSettingsOut)
def get_gym_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    gym = db.query(GymSettings).filter(GymSettings.id == current_user.gym_id).first()
    if not gym:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gym profile not configured")
    return gym


@router.get("/plans", response_model=list[PlanOut])
def list_active_plans(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(MembershipPlan)
        .filter(MembershipPlan.gym_id == current_user.gym_id, MembershipPlan.is_active.is_(True))
        .order_by(MembershipPlan.duration_days.asc())
        .all()
    )


@router.get("/notifications", response_model=list[NotificationOut])
def list_my_notifications(
    category: str | None = Query(default=None),
    unread_only: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Notification).filter(Notification.user_id == current_user.id)
    if category:
        query = query.filter(Notification.category == category)
    if unread_only:
        query = query.filter(Notification.is_read.is_(False))
    return query.order_by(Notification.created_at.desc()).limit(60).all()


@router.get("/search")
def global_search(
    q: str = Query(..., min_length=1, max_length=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    needle = q.strip().lower()
    results: list[dict] = []

    if current_user.role == UserRole.OWNER.value:
        members = (
            db.query(MemberProfile)
            .options(joinedload(MemberProfile.user))
            .filter(MemberProfile.gym_id == current_user.gym_id)
            .all()
        )
        for m in members:
            if needle in m.user.full_name.lower() or needle in m.member_code.lower() or needle in (m.user.phone or "").lower():
                results.append({"type": "member", "title": m.user.full_name, "subtitle": m.member_code, "link": f"/owner/members/{m.id}"})
        trainers = (
            db.query(TrainerProfile)
            .options(joinedload(TrainerProfile.user))
            .filter(TrainerProfile.gym_id == current_user.gym_id)
            .all()
        )
        for t in trainers:
            if needle in t.user.full_name.lower() or needle in t.trainer_code.lower() or needle in (t.specialization or "").lower():
                results.append({"type": "trainer", "title": t.user.full_name, "subtitle": t.specialization or t.trainer_code, "link": "/owner/trainers"})
        plans = db.query(MembershipPlan).filter(MembershipPlan.gym_id == current_user.gym_id).all()
        for p in plans:
            if needle in p.name.lower():
                results.append({"type": "plan", "title": p.name, "subtitle": f"{p.duration_days} days · ₹{p.amount}", "link": "/owner/plans"})
    elif current_user.role == UserRole.TRAINER.value:
        trainer = db.query(TrainerProfile).filter(TrainerProfile.user_id == current_user.id).first()
        if trainer:
            links = (
                db.query(TrainerClient)
                .options(joinedload(TrainerClient.member).joinedload(MemberProfile.user))
                .filter(TrainerClient.trainer_id == trainer.id, TrainerClient.status == TrainerClientStatus.ACCEPTED.value)
                .all()
            )
            for l in links:
                m = l.member
                if needle in m.user.full_name.lower() or needle in m.member_code.lower():
                    results.append({"type": "client", "title": m.user.full_name, "subtitle": m.member_code, "link": f"/trainer/clients/{m.id}"})
            exercises = (
                db.query(Exercise)
                .filter(Exercise.gym_id == current_user.gym_id, Exercise.is_archived.is_(False))
                .all()
            )
            for ex in exercises:
                if needle in ex.name.lower() or needle in ex.muscle_group.lower():
                    results.append({"type": "exercise", "title": ex.name, "subtitle": ex.muscle_group, "link": "/trainer/exercises"})
    else:
        trainers = (
            db.query(TrainerProfile)
            .join(User, TrainerProfile.user_id == User.id)
            .options(joinedload(TrainerProfile.user))
            .filter(TrainerProfile.gym_id == current_user.gym_id, User.is_active.is_(True))
            .all()
        )
        for t in trainers:
            if needle in t.user.full_name.lower() or needle in (t.specialization or "").lower():
                results.append({"type": "trainer", "title": t.user.full_name, "subtitle": t.specialization or "Trainer", "link": "/member/find-trainer"})
        plans = db.query(MembershipPlan).filter(MembershipPlan.gym_id == current_user.gym_id, MembershipPlan.is_active.is_(True)).all()
        for p in plans:
            if needle in p.name.lower():
                results.append({"type": "plan", "title": p.name, "subtitle": f"{p.duration_days} days · ₹{p.amount}", "link": "/member/payments"})

    return results[:12]


@router.patch("/notifications/{notification_id}/read", response_model=NotificationOut)
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notif = (
        db.query(Notification)
        .filter(Notification.id == notification_id, Notification.user_id == current_user.id)
        .first()
    )
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    notif.is_read = True
    db.commit()
    db.refresh(notif)
    return notif


@router.post("/notifications/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .update({"is_read": True})
    )
    db.commit()
    return {"message": "All notifications marked as read"}


@router.post("/uploads/media", response_model=UploadResponse)
async def upload_media_file(
    category: str = Form("profiles"),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    allowed_categories = {"profiles", "exercises", "qr", "logos"}
    if category not in allowed_categories:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid upload category")

    if category in {"qr", "logos"} and current_user.role != UserRole.OWNER.value:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the gym owner can upload gym branding or QR")
    if category == "exercises" and current_user.role not in {UserRole.OWNER.value, UserRole.TRAINER.value}:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only trainers or owners can upload exercise media")

    url = await save_uploaded_file(file, subdir=category, allow_video=(category == "exercises"))
    return UploadResponse(url=url, filename=file.filename or "upload")
