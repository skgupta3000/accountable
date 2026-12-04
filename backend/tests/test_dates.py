"""Today, this month and the last 30 days are local; timestamps are UTC (Concern 10)."""

from datetime import date, datetime, timezone

from sqlalchemy import select

from accountable import config
from accountable.crm.tables import activities


def test_today_is_local_not_utc():
    # 03:00 UTC on 1 December is still 30 November in New York.
    config.set_now(datetime(2026, 12, 1, 3, 0, tzinfo=timezone.utc))
    assert config.today() == date(2026, 11, 30)
    # 05:30 UTC is 00:30 on 1 December in New York.
    config.set_now(datetime(2026, 12, 1, 5, 30, tzinfo=timezone.utc))
    assert config.today() == date(2026, 12, 1)


def test_time_zone_follows_setting(monkeypatch):
    config.set_now(datetime(2026, 12, 31, 23, 30, tzinfo=timezone.utc))
    monkeypatch.setenv("ACCOUNTABLE_TZ", "Asia/Tokyo")
    assert config.today() == date(2027, 1, 1)
    monkeypatch.setenv("ACCOUNTABLE_TZ", "America/Los_Angeles")
    assert config.today() == date(2026, 12, 31)


def test_month_arithmetic_across_year_boundaries():
    assert config.month_start(date(2026, 12, 31)) == date(2026, 12, 1)
    assert config.add_months(date(2026, 12, 15), 1) == date(2027, 1, 1)
    assert config.add_months(date(2026, 1, 31), -1) == date(2025, 12, 1)
    assert config.add_months(date(2026, 12, 2), -11) == date(2026, 1, 1)
    assert config.add_months(date(2026, 3, 31), -12) == date(2025, 3, 1)


def test_last_30_days_counts_today():
    config.set_now(datetime(2026, 3, 1, 15, 0, tzinfo=timezone.utc))
    assert config.last_30_days_start() == date(2026, 1, 31)


def test_start_of_day_is_local_midnight_in_utc():
    assert config.start_of_day_utc(date(2026, 12, 2)) == datetime(2026, 12, 2, 5, 0, tzinfo=timezone.utc)
    assert config.start_of_day_utc(date(2026, 7, 2)) == datetime(2026, 7, 2, 4, 0, tzinfo=timezone.utc)


def test_timestamps_are_stored_and_returned_in_utc(engine):
    local = datetime(2026, 12, 2, 9, 30).replace(tzinfo=config.local_tz())
    with engine.begin() as conn:
        from accountable.crm.tables import contacts, organizations
        conn.execute(organizations.insert().values(id=1, name="A"))
        conn.execute(contacts.insert().values(id=1, name="B", organization_id=1))
        conn.execute(activities.insert().values(type="note", contact_id=1, description="x", occurred_at=local))
        row = conn.execute(select(activities)).mappings().one()
    assert row["occurred_at"] == datetime(2026, 12, 2, 14, 30, tzinfo=timezone.utc)
    assert row["occurred_at"].tzinfo is not None
    assert row["created_at"] == config.now()


def test_now_and_today_can_be_fixed():
    assert config.now() == datetime(2026, 12, 2, 15, 0, tzinfo=timezone.utc)
    assert config.today() == date(2026, 12, 2)
