from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

from app.core.config import get_settings


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def get_gym_tz(tz_name: str | None = None) -> ZoneInfo:
    settings = get_settings()
    return ZoneInfo(tz_name or settings.TIMEZONE)


def gym_now(tz_name: str | None = None) -> datetime:
    return datetime.now(get_gym_tz(tz_name))


def gym_today(tz_name: str | None = None) -> date:
    return gym_now(tz_name).date()
