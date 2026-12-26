from sqlalchemy.orm import Session

from app.core.constants import UserRole
from app.models.user import Notification, User


def create_notification(
    db: Session,
    user_id: int,
    title: str,
    message: str,
    category: str = "general",
    link: str | None = None,
    gym_id: int = 1,
) -> Notification:
    notif = Notification(
        gym_id=gym_id,
        user_id=user_id,
        title=title,
        message=message,
        category=category,
        link=link,
    )
    db.add(notif)
    return notif


def notify_owners(
    db: Session,
    gym_id: int,
    title: str,
    message: str,
    category: str = "general",
    link: str | None = None,
) -> None:
    owners = (
        db.query(User)
        .filter(User.gym_id == gym_id, User.role == UserRole.OWNER.value, User.is_active.is_(True))
        .all()
    )
    for owner in owners:
        create_notification(
            db=db,
            user_id=owner.id,
            title=title,
            message=message,
            category=category,
            link=link,
            gym_id=gym_id,
        )
