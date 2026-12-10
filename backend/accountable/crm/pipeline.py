"""The pipeline board and the move route (uses the stage-change and position functions in deals.py)."""

from typing import Annotated, Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import Connection, Engine, and_, or_

from .. import config
from ..db import get_engine, transaction
from .deals import DEAL_ROW, Stage, deal_rows, move_deal
from .stages import CLOSED_STAGES, OPEN_STAGES, STAGES
from .tables import deals

router = APIRouter(tags=["pipeline"])


class MoveIn(BaseModel):
    stage: Stage
    before_id: int | None = None  # the card that will sit above it
    after_id: int | None = None  # the card that will sit below it


def board(conn: Connection) -> dict:
    """Open deals, plus Won and Lost closed in the last 30 days, by stage and position (R-API-09)."""
    since = config.last_30_days_start()
    rows = deal_rows(
        conn,
        DEAL_ROW.where(
            or_(
                deals.c.stage.in_(OPEN_STAGES),
                and_(deals.c.stage.in_(CLOSED_STAGES), deals.c.close_date >= since),
            )
        ).order_by(deals.c.position, deals.c.id),
    )

    columns: list[dict[str, Any]] = []
    for stage in STAGES:
        cards = [r for r in rows if r["stage"] == stage]
        columns.append(
            {
                "stage": stage,
                "count": len(cards),
                "value": sum(c["value"] for c in cards),
                "expected": sum(c["expected"] for c in cards),
                "deals": cards,
            }
        )
    open_columns = [c for c in columns if c["stage"] in OPEN_STAGES]
    return {
        "columns": columns,
        "totals": {
            "count": sum(c["count"] for c in open_columns),
            "value": sum(c["value"] for c in open_columns),
            "expected": sum(c["expected"] for c in open_columns),
            "late": sum(1 for r in rows if r["is_late"]),
        },
        "closed_since": since,
    }


EngineDep = Annotated[Engine, Depends(get_engine)]


@router.get("/pipeline")
def board_route(engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return board(conn)


@router.post("/deals/{deal_id}/move")
def move_route(deal_id: int, body: MoveIn, engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return move_deal(conn, deal_id, body.stage, body.before_id, body.after_id)
