"""Dashboard figures, in one call (R-API-12 to R-API-17)."""

from datetime import date, timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends
from sqlalchemy import Connection, Engine, and_, func, select

from .. import config
from ..db import get_engine, transaction
from .activities import NEWEST_FIRST
from .activities import ROW as ACTIVITY_ROW
from .activities import present as present_activity
from .deals import expected, late_condition
from .stages import OPEN_STAGES
from .tables import activities, deals

router = APIRouter(tags=["dashboard"])

RECENT_COUNT = 15
FOLLOW_UP_DAYS = 14


def monthly(conn: Connection) -> list[dict]:
    """Deals won and revenue won, for each of the last 12 months ending with this one, by close date."""
    today = config.today()
    first = config.add_months(today, -11)
    months = [config.add_months(today, -11 + i) for i in range(12)]
    figures: dict[date, dict[str, Any]] = {m: {"month": m, "won_count": 0, "won_value": 0} for m in months}
    won = conn.execute(
        select(deals.c.close_date, deals.c.value).where(
            deals.c.stage == "won", deals.c.close_date >= first, deals.c.close_date <= today
        )
    )
    for close_date, value in won:
        bucket = figures[config.month_start(close_date)]
        bucket["won_count"] += 1
        bucket["won_value"] += value
    return list(figures.values())


def open_pipeline(conn: Connection) -> dict:
    rows = conn.execute(
        select(deals.c.stage, func.count(), func.sum(deals.c.value), func.sum(deals.c.value * deals.c.probability))
        .where(deals.c.stage.in_(OPEN_STAGES))
        .group_by(deals.c.stage)
    ).all()
    found = {stage: (count, value or 0, round((weighted or 0) / 100)) for stage, count, value, weighted in rows}
    stages: list[dict[str, Any]] = [
        {
            "stage": s,
            "count": found.get(s, (0, 0, 0))[0],
            "value": found.get(s, (0, 0, 0))[1],
            "expected": found.get(s, (0, 0, 0))[2],
        }
        for s in OPEN_STAGES
    ]
    return {
        "stages": stages,
        "count": sum(s["count"] for s in stages),
        "value": sum(s["value"] for s in stages),
        "expected": sum(s["expected"] for s in stages),
    }


def funnel(conn: Connection) -> dict:
    """For deals created in the last 12 months: the value that reached each stage, and how much was won (Concern 4).

    A won deal counts as having reached every stage before Won.
    """
    since = config.start_of_day_utc(config.add_months(config.today(), -11))
    rows = conn.execute(
        select(deals.c.stage, deals.c.furthest_stage, deals.c.value).where(deals.c.created_at >= since)
    ).all()
    steps: list[dict[str, Any]] = []
    for stage in OPEN_STAGES:
        rank = OPEN_STAGES.index(stage)
        reached = [r for r in rows if r.stage == "won" or OPEN_STAGES.index(r.furthest_stage) >= rank]
        steps.append({"stage": stage, "count": len(reached), "value": sum(r.value for r in reached)})
    won = [r for r in rows if r.stage == "won"]
    steps.append({"stage": "won", "count": len(won), "value": sum(r.value for r in won)})
    entered = steps[0]["value"]
    return {"stages": steps, "won_share": round(steps[-1]["value"] / entered, 4) if entered else 0}


def kpis(conn: Connection, pipeline: dict, months: list[dict]) -> dict:
    today = config.today()
    this_month = config.month_start(today)
    last_month = config.add_months(today, -1)

    def won_between(start, end) -> int:
        return conn.execute(
            select(func.coalesce(func.sum(deals.c.value), 0)).where(
                deals.c.stage == "won", deals.c.close_date >= start, deals.c.close_date < end
            )
        ).scalar_one()

    closed = dict(
        conn.execute(
            select(deals.c.stage, func.count())
            .where(
                deals.c.stage.in_(("won", "lost")),
                deals.c.close_date >= months[0]["month"],
                deals.c.close_date <= today,
            )
            .group_by(deals.c.stage)
        ).all()
    )
    won, lost = closed.get("won", 0), closed.get("lost", 0)
    return {
        "won_this_month": won_between(this_month, today + timedelta(days=1)),
        "won_last_month": won_between(last_month, this_month),
        "open_value": pipeline["value"],
        "open_count": pipeline["count"],
        "expected": pipeline["expected"],
        "win_rate": round(won / (won + lost), 4) if won + lost else None,
        "late_count": conn.execute(select(func.count()).select_from(deals).where(late_condition())).scalar_one(),
    }


def recent_activity(conn: Connection) -> list[dict]:
    rows = conn.execute(ACTIVITY_ROW.order_by(*NEWEST_FIRST).limit(RECENT_COUNT)).mappings()
    return [present_activity(r) for r in rows]


def follow_ups(conn: Connection) -> list[dict]:
    """Not-done follow-ups: overdue first, then due in the next 14 days."""
    until = config.today() + timedelta(days=FOLLOW_UP_DAYS)
    rows = conn.execute(
        ACTIVITY_ROW.where(
            and_(
                activities.c.follow_up_date.is_not(None),
                activities.c.follow_up_done.is_(False),
                activities.c.follow_up_date <= until,
            )
        ).order_by(activities.c.follow_up_date, activities.c.id)
    ).mappings()
    return [present_activity(r) for r in rows]


def dashboard(conn: Connection) -> dict:
    months = monthly(conn)
    pipeline = open_pipeline(conn)
    return {
        "today": config.today(),
        "monthly": months,
        "pipeline": pipeline,
        "funnel": funnel(conn),
        "kpis": kpis(conn, pipeline, months),
        "recent_activity": recent_activity(conn),
        "follow_ups": follow_ups(conn),
    }


EngineDep = Annotated[Engine, Depends(get_engine)]


@router.get("/dashboard")
def dashboard_route(engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return dashboard(conn)


__all__ = ["dashboard", "expected", "router"]
