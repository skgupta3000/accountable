"""Dashboard figures against a hand-checked data set (R-API-12 to R-API-17, C4).

Today is Wednesday 2 December 2026, so the 12 months are January to December 2026.
"""

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import update

from accountable import config
from accountable.crm.tables import deals

K = 100_000  # $1,000 in cents


@pytest.fixture
def data(client, make, engine):
    org = make.org("Acme")
    jane = make.contact(org, "Jane")
    d = {}
    d["won_dec"] = make.deal(org, "Won Dec", value=10 * K, stage="won", close_date="2026-12-01")
    d["won_nov"] = make.deal(org, "Won Nov", value=20 * K, stage="won", close_date="2026-11-15")
    d["won_jan"] = make.deal(org, "Won Jan", value=5 * K, stage="won", close_date="2026-01-10")
    d["won_old"] = make.deal(org, "Won last year", value=7 * K, stage="won", close_date="2025-12-31")
    lost = make.deal(org, "Lost Oct", value=8 * K)
    client.post(f"/api/deals/{lost['id']}/move", json={"stage": "proposal"})
    client.post(f"/api/deals/{lost['id']}/move", json={"stage": "lost"})
    client.patch(f"/api/deals/{lost['id']}", json={"close_date": "2026-10-01"})
    d["late"] = make.deal(org, "Late new", value=1 * K, close_date="2026-11-30", contact=jane)
    d["proposal"] = make.deal(org, "Proposal", value=4 * K, stage="proposal", close_date="2027-01-10")
    d["negotiation"] = make.deal(org, "Negotiation", value=6 * K, stage="negotiation", probability=60)
    ancient = make.deal(org, "Created long ago", value=50 * K, stage="negotiation")
    with engine.begin() as conn:
        conn.execute(update(deals).where(deals.c.id == ancient["id"])
                     .values(created_at=datetime(2025, 6, 1, tzinfo=timezone.utc)))
    d["ancient"] = ancient
    d["jane"] = jane
    return d


def dash(client):
    return client.get("/api/dashboard").json()


def test_monthly_won_count_and_revenue_for_the_last_12_months(client, data):
    monthly = dash(client)["monthly"]
    assert [m["month"] for m in monthly] == [f"2026-{m:02d}-01" for m in range(1, 13)]
    by_month = {m["month"][:7]: (m["won_count"], m["won_value"]) for m in monthly}
    assert by_month["2026-01"] == (1, 5 * K)
    assert by_month["2026-11"] == (1, 20 * K)
    assert by_month["2026-12"] == (1, 10 * K)
    assert sum(m["won_count"] for m in monthly) == 3


def test_open_pipeline_by_stage(client, data):
    pipeline = dash(client)["pipeline"]
    stages = {s["stage"]: (s["count"], s["value"], s["expected"]) for s in pipeline["stages"]}
    assert stages == {
        "new": (1, 1 * K, K // 10),
        "qualified": (0, 0, 0),
        "proposal": (1, 4 * K, 2 * K),
        "negotiation": (2, 56 * K, 3_600 * 100 + 37_500 * 100),
    }
    assert (pipeline["count"], pipeline["value"], pipeline["expected"]) == (4, 61 * K, 100 * 100 + 2 * K + 41_100 * 100)


def test_funnel_from_furthest_stage(client, data):
    funnel = dash(client)["funnel"]
    steps = {s["stage"]: (s["count"], s["value"]) for s in funnel["stages"]}
    # Deals created in the last 12 months: the four won (42K), lost after Proposal (8K),
    # new (1K), proposal (4K) and negotiation (6K). "Created long ago" is left out.
    assert list(steps) == ["new", "qualified", "proposal", "negotiation", "won"]
    assert steps["new"] == (8, 61 * K)
    assert steps["qualified"] == (7, 60 * K)
    assert steps["proposal"] == (7, 60 * K)
    assert steps["negotiation"] == (5, 48 * K)
    assert steps["won"] == (4, 42 * K)
    assert funnel["won_share"] == round(42 / 61, 4)


def test_kpis(client, data):
    kpis = dash(client)["kpis"]
    assert kpis == {
        "won_this_month": 10 * K,
        "won_last_month": 20 * K,
        "open_value": 61 * K,
        "open_count": 4,
        "expected": 100 * 100 + 2 * K + 41_100 * 100,
        "win_rate": 0.75,  # 3 won ÷ 4 closed in the last 12 months
        "late_count": 1,
    }


def test_recent_activity_is_the_last_15_in_order(client, make, data):
    for day in range(1, 18):
        make.activity(f"Note {day}", contact=data["jane"], occurred_at=f"2026-11-{day:02d}T12:00:00Z")
    recent = dash(client)["recent_activity"]
    assert len(recent) == 15
    # The two stage changes from setting up "Lost Oct" happened now, so they come first.
    assert [a["description"] for a in recent[:2]] == ["Moved from Proposal to Lost", "Moved from New to Proposal"]
    assert [a["description"] for a in recent[2:]] == [f"Note {d}" for d in range(17, 4, -1)]
    assert recent[0]["deal_name"] == "Lost Oct"


def test_follow_ups_overdue_first_then_the_next_14_days(client, make, data):
    jane = data["jane"]
    for due, text in [("2026-12-16", "In 14 days"), ("2026-11-25", "Overdue a week"), ("2026-12-17", "In 15 days"),
                      ("2026-12-02", "Due today"), ("2026-12-01", "Overdue a day")]:
        make.activity(text, contact=jane, follow_up_date=due)
    done = make.activity("Done already", contact=jane, follow_up_date="2026-11-20")
    client.patch(f"/api/activities/{done['id']}", json={"follow_up_done": True})
    follow_ups = dash(client)["follow_ups"]
    assert [f["description"] for f in follow_ups] == ["Overdue a week", "Overdue a day", "Due today", "In 14 days"]
    assert [f["overdue"] for f in follow_ups] == [True, True, False, False]


def test_figures_change_after_a_deal_is_won_or_a_follow_up_is_added(client, make, data):
    before = dash(client)
    client.post(f"/api/deals/{data['proposal']['id']}/move", json={"stage": "won"})
    make.activity("Chase contract", contact=data["jane"], follow_up_date="2026-12-04")
    after = dash(client)
    assert after["kpis"]["won_this_month"] == before["kpis"]["won_this_month"] + 4 * K
    assert after["monthly"][-1]["won_count"] == 2
    assert after["kpis"]["open_count"] == before["kpis"]["open_count"] - 1
    assert after["kpis"]["win_rate"] == 0.8
    assert len(after["follow_ups"]) == len(before["follow_ups"]) + 1
    assert after["recent_activity"][0]["description"] in ("Chase contract", "Moved from Proposal to Won")


def test_month_boundaries_in_local_time(client, make):
    org = make.org()
    make.deal(org, "Won 1 Dec", stage="won", close_date="2026-12-01")
    make.deal(org, "Won 30 Nov", stage="won", close_date="2026-11-30", value=3 * K)
    # 04:00 UTC on 1 December is still 30 November in New York.
    config.set_now(datetime(2026, 12, 1, 4, 0, tzinfo=timezone.utc))
    data = dash(client)
    assert data["today"] == "2026-11-30"
    assert data["monthly"][-1]["month"] == "2026-11-01"
    assert data["kpis"]["won_this_month"] == 3 * K
    config.set_now(datetime(2026, 12, 1, 6, 0, tzinfo=timezone.utc) + timedelta(hours=1))
    data = dash(client)
    assert data["monthly"][-1]["month"] == "2026-12-01"
    assert data["kpis"]["won_last_month"] == 3 * K


def test_empty_database(client):
    data = dash(client)
    assert data["kpis"]["win_rate"] is None and data["funnel"]["won_share"] == 0
    assert len(data["monthly"]) == 12 and data["recent_activity"] == [] and data["follow_ups"] == []
