"""Settings and the app's idea of "now" and "today".

Every date calculation goes through `now()` and `today()` so tests can fix the
date (Concern 10). Timestamps are UTC; "today", "this month" and "the last 30
days" are worked out in the local time zone of the computer running the app.
"""

import os
from datetime import date, datetime, time, timedelta, timezone, tzinfo
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB = ROOT / "backend" / "data" / "accountable.db"


def db_path() -> Path:
    """The database file: `ACCOUNTABLE_DB` if set (relative to the repo root), else the default."""
    value = os.environ.get("ACCOUNTABLE_DB")
    if not value:
        return DEFAULT_DB
    path = Path(value)
    return path if path.is_absolute() else ROOT / path


def test_mode() -> bool:
    """True when the end-to-end tests run the backend (adds the test-only reset route)."""
    return os.environ.get("ACCOUNTABLE_TEST_MODE") == "1"


def local_tz() -> tzinfo:
    """`ACCOUNTABLE_TZ` (an IANA name such as Europe/London) if set, else the computer's time zone."""
    name = os.environ.get("ACCOUNTABLE_TZ")
    if name:
        return ZoneInfo(name)
    return datetime.now().astimezone().tzinfo or timezone.utc


_fixed_now: datetime | None = None


def set_now(value: datetime | None) -> None:
    """Fix the current time (tests only). Pass None to go back to the real clock."""
    global _fixed_now
    if value is not None and value.tzinfo is None:
        raise ValueError("set_now needs a time-zone-aware datetime")
    _fixed_now = value


def now() -> datetime:
    """The current time, in UTC."""
    if _fixed_now is not None:
        return _fixed_now.astimezone(timezone.utc)
    return datetime.now(timezone.utc)


def local_now() -> datetime:
    return now().astimezone(local_tz())


def today() -> date:
    """Today's date in the local time zone."""
    return local_now().date()


def month_start(day: date) -> date:
    return day.replace(day=1)


def add_months(day: date, months: int) -> date:
    """The first day of the month `months` away from `day`'s month."""
    index = day.year * 12 + (day.month - 1) + months
    return date(index // 12, index % 12 + 1, 1)


def start_of_day_utc(day: date) -> datetime:
    """Local midnight at the start of `day`, as a UTC timestamp."""
    return datetime.combine(day, time(), tzinfo=local_tz()).astimezone(timezone.utc)


def last_30_days_start() -> date:
    """The first date in "the last 30 days", counting today."""
    return today() - timedelta(days=29)
