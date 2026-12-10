"""Sample data (R-SEED-01 to R-SEED-06, R-CMD-04, C4, C12)."""

import subprocess
import sys
from collections import Counter
from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import func, select

from accountable import config, seed
from accountable.crm.stages import CLOSED_STAGES, OPEN_STAGES, furthest
from accountable.crm.tables import activities, contacts, deals, organizations
from accountable.db import make_engine
from accountable.main import create_app


def rows(engine, table):
    with engine.connect() as conn:
        return [dict(r) for r in conn.execute(select(table).order_by(table.c.id)).mappings()]


def test_builds_every_record_type_at_demo_size(seeded):
    assert len(rows(seeded, organizations)) == 40
    assert len(rows(seeded, contacts)) == 200
    assert len(rows(seeded, deals)) == 120
    assert 350 <= len(rows(seeded, activities)) <= 500


def test_organizations_across_industries_with_websites(seeded):
    orgs = rows(seeded, organizations)
    industries = {o["industry"] for o in orgs}
    for needed in ("Software", "Manufacturing", "Healthcare", "Retail", "Logistics", "Finance", "Education"):
        assert needed in industries
    assert all(o["website"].startswith("https://www.") for o in orgs)
    assert len({o["name"] for o in orgs}) == 40


def test_contacts_at_every_status_each_at_an_organization(seeded):
    people = rows(seeded, contacts)
    assert set(Counter(c["status"] for c in people)) == {"lead", "qualified", "customer"}
    assert all(c["organization_id"] for c in people)
    assert all(min(Counter(c["status"] for c in people).values()) >= 20 for _ in [0])


def test_deals_at_every_stage(seeded):
    by_stage = Counter(d["stage"] for d in rows(seeded, deals))
    assert set(by_stage) == set(OPEN_STAGES) | set(CLOSED_STAGES)
    assert all(n >= 5 for n in by_stage.values())


def test_won_and_lost_spread_over_12_months_with_some_recent(seeded):
    today = config.today()
    closed = [d for d in rows(seeded, deals) if d["stage"] in CLOSED_STAGES]
    won_months = {config.month_start(d["close_date"]) for d in closed if d["stage"] == "won"}
    assert len(won_months) == 12
    assert all(config.add_months(today, -11) <= d["close_date"] <= today for d in closed)
    recent = Counter(d["stage"] for d in closed if d["close_date"] >= config.last_30_days_start())
    assert recent["won"] >= 3 and recent["lost"] >= 2


def test_open_deals_close_ahead_and_a_few_run_late(seeded):
    today = config.today()
    open_deals = [d for d in rows(seeded, deals) if d["stage"] in OPEN_STAGES]
    late = [d for d in open_deals if d["close_date"] < today]
    assert 3 <= len(late) <= 10
    ahead = {config.month_start(d["close_date"]) for d in open_deals if d["close_date"] >= today}
    assert len(ahead) >= 3


def test_follow_ups_overdue_and_upcoming(seeded):
    today = config.today()
    pending = [a for a in rows(seeded, activities) if a["follow_up_date"] and not a["follow_up_done"]]
    assert sum(a["follow_up_date"] < today for a in pending) >= 3
    assert sum(today <= a["follow_up_date"] <= today + timedelta(days=14) for a in pending) >= 3


def test_activities_across_contacts_and_deals(seeded):
    acts = rows(seeded, activities)
    kinds = Counter(a["type"] for a in acts)
    assert set(kinds) == {"note", "call", "email", "stage_change"}
    assert any(a["contact_id"] and a["deal_id"] for a in acts)
    assert any(a["contact_id"] and not a["deal_id"] for a in acts)
    assert any(a["deal_id"] and not a["contact_id"] for a in acts)
    assert all(a["occurred_at"] <= config.now() for a in acts)


def test_stage_history_matches_each_deal(seeded):
    acts = rows(seeded, activities)
    for deal in rows(seeded, deals):
        history = sorted(
            (a for a in acts if a["type"] == "stage_change" and a["deal_id"] == deal["id"]),
            key=lambda a: a["occurred_at"],
        )
        stage, reached = "new", "new"
        for a in history:
            assert a["from_stage"] == stage
            assert a["description"] == f"Moved from {a['from_stage'].title()} to {a['to_stage'].title()}"
            assert a["contact_id"] == deal["contact_id"]
            stage = a["to_stage"]
            reached = furthest(reached, stage)
        assert stage == deal["stage"], deal
        assert reached == deal["furthest_stage"], deal
        assert deal["created_at"] <= (history[0]["occurred_at"] if history else config.now())


def test_main_contact_works_at_the_deals_organization(seeded):
    people = {c["id"]: c for c in rows(seeded, contacts)}
    for d in rows(seeded, deals):
        if d["contact_id"]:
            assert people[d["contact_id"]]["organization_id"] == d["organization_id"]


def test_positions_are_distinct_within_each_column(seeded):
    by_stage: dict[str, list[float]] = {}
    for d in rows(seeded, deals):
        by_stage.setdefault(d["stage"], []).append(d["position"])
    for positions in by_stage.values():
        assert len(set(positions)) == len(positions)


def test_same_data_every_run(tmp_path):
    first = make_engine(tmp_path / "a.db")
    second = make_engine(tmp_path / "b.db")
    seed.reset(first)
    seed.reset(second)
    for table in (organizations, contacts, deals, activities):
        assert rows(first, table) == rows(second, table)
    first.dispose()
    second.dispose()


def test_full_size_set_for_speed_checks(tmp_path):
    engine = make_engine(tmp_path / "full.db")
    built = seed.reset(engine, "full")
    assert built.contacts == 5000 and built.deals == 2000
    with engine.connect() as conn:
        assert conn.execute(select(func.count()).select_from(contacts)).scalar_one() == 5000
    engine.dispose()


def test_new_database_is_seeded_on_start_up(tmp_path):
    path = tmp_path / "fresh.db"
    assert not path.exists()
    with TestClient(create_app(path, test_mode=False)) as client:
        assert client.get("/api/hello").status_code == 200
    engine = make_engine(path)
    assert len(rows(engine, deals)) == 120
    engine.dispose()


def test_existing_database_is_not_reseeded_on_start_up(tmp_path):
    path = tmp_path / "kept.db"
    with TestClient(create_app(path, test_mode=False)):
        pass
    engine = make_engine(path)
    with engine.begin() as conn:
        conn.execute(activities.delete())
        conn.execute(deals.delete())
    with TestClient(create_app(path, test_mode=False)):
        pass
    assert rows(engine, deals) == []
    engine.dispose()


def test_seed_command_rebuilds_the_database(tmp_path):
    path = tmp_path / "cmd.db"
    engine = make_engine(path)
    seed.reset(engine)
    with engine.begin() as conn:
        conn.execute(activities.delete())
        conn.execute(deals.delete())
    engine.dispose()
    env = {**__import__("os").environ, "ACCOUNTABLE_DB": str(path)}
    result = subprocess.run(
        [sys.executable, "-m", "accountable.seed"], env=env, capture_output=True, text=True, check=False
    )
    assert result.returncode == 0, result.stderr
    assert "Database reset to the sample data" in result.stdout
    engine = make_engine(path)
    assert len(rows(engine, deals)) == 120
    engine.dispose()
