from sqlalchemy.orm import Session

from app.models.user import AuditLog


def record_audit_log(
    db: Session,
    actor_user_id: int | None,
    action: str,
    entity_type: str,
    entity_id: int | None = None,
    details: str | None = None,
    gym_id: int = 1,
) -> AuditLog:
    entry = AuditLog(
        gym_id=gym_id,
        actor_user_id=actor_user_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        details=details,
    )
    db.add(entry)
    return entry
