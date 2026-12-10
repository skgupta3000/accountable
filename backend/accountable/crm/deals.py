"""Deals: request models, queries and routes, plus the one function that applies a
stage change and the fractional positions used to order the board."""

from collections.abc import Mapping
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import Connection, Engine, Select, and_, bindparam, case, delete, func, insert, or_, select, update

from .. import config
from ..db import get_engine, list_page, transaction
from ..errors import bad_request, count_of, not_found, required_text
from .listing import ListParams
from .stages import CLOSED_STAGES, LABELS, OPEN_STAGES, STAGES, USUAL_PROBABILITY, furthest
from .tables import activities, contacts, deals, organizations

router = APIRouter(prefix="/deals", tags=["deals"])

Stage = Literal["new", "qualified", "proposal", "negotiation", "won", "lost"]

# Positions closer together than this get renumbered (R-API-10).
MIN_GAP = 1e-6


# ---------------------------------------------------------------- models


def _non_negative_value(value: int | None) -> int | None:
    if value is not None and value < 0:
        raise ValueError("Value can't be negative.")
    return value


def _percentage(value: int | None) -> int | None:
    if value is not None and not 0 <= value <= 100:
        raise ValueError("Probability must be between 0 and 100.")
    return value


class DealIn(BaseModel):
    name: str
    organization_id: int
    contact_id: int | None = None
    stage: Stage = "new"
    value: int = Field(description="US dollars, in cents")
    probability: int | None = None
    close_date: date | None = None

    _name = field_validator("name")(required_text)
    _value = field_validator("value")(_non_negative_value)
    _probability = field_validator("probability")(_percentage)


class DealPatch(BaseModel):
    """The same fields, each optional: only the ones sent change, and the required ones can't be cleared."""

    name: str | None = None
    organization_id: int | None = None
    contact_id: int | None = None
    stage: Stage | None = None
    value: int | None = None
    probability: int | None = None
    close_date: date | None = None

    _name = field_validator("name")(required_text)
    _value = field_validator("value")(_non_negative_value)
    _probability = field_validator("probability")(_percentage)

    @field_validator("organization_id", "stage", "value")
    @classmethod
    def _not_null(cls, value, info):
        if value is None:
            raise ValueError(f"{info.field_name.replace('_id', '').replace('_', ' ').capitalize()} is required.")
        return value


# ---------------------------------------------------------------- rows

DEAL_ROW = (
    select(
        deals,
        organizations.c.name.label("organization_name"),
        contacts.c.name.label("contact_name"),
    )
    .join(organizations, organizations.c.id == deals.c.organization_id)
    .outerjoin(contacts, contacts.c.id == deals.c.contact_id)
)


def is_late(stage: str, close_date: date | None) -> bool:
    """R-RULE-05: still open and past its close date."""
    return stage in OPEN_STAGES and close_date is not None and close_date < config.today()


def expected(value: int, probability: int) -> int:
    """R-RULE-06: value × probability, in cents."""
    return round(value * probability / 100)


def present(row: Mapping) -> dict:
    deal = dict(row)
    deal["is_late"] = is_late(deal["stage"], deal["close_date"])
    deal["expected"] = expected(deal["value"], deal["probability"])
    return deal


def deal_rows(conn: Connection, query: Select) -> list[dict]:
    return [present(r) for r in conn.execute(query).mappings()]


def late_condition():
    return and_(deals.c.stage.in_(OPEN_STAGES), deals.c.close_date < config.today())


SORTS = {
    "name": func.lower(deals.c.name),
    "organization": func.lower(organizations.c.name),
    "contact": func.lower(contacts.c.name),
    "stage": case({stage: i for i, stage in enumerate(STAGES)}, value=deals.c.stage),
    "value": deals.c.value,
    "probability": deals.c.probability,
    "expected": deals.c.value * deals.c.probability,
    "close_date": deals.c.close_date,
    "created_at": deals.c.created_at,
}


def list_deals(
    conn: Connection,
    params: ListParams,
    *,
    stage: str | None = None,
    organization_id: int | None = None,
    contact_id: int | None = None,
    late: bool = False,
) -> dict:
    query = DEAL_ROW
    if stage:
        query = query.where(deals.c.stage == stage)
    if organization_id:
        query = query.where(deals.c.organization_id == organization_id)
    if contact_id:
        query = query.where(deals.c.contact_id == contact_id)
    if late:
        query = query.where(late_condition())
    page = list_page(
        conn,
        query,
        search=[deals.c.name, organizations.c.name, contacts.c.name],
        sorts=SORTS,
        default_sort="created_at",
        default_direction="desc",
        tiebreak=deals.c.id,
        **params.as_kwargs(),
    )
    page["items"] = [present(r) for r in page["items"]]
    return page


def get_row(conn: Connection, deal_id: int) -> dict:
    row = conn.execute(DEAL_ROW.where(deals.c.id == deal_id)).mappings().first()
    if row is None:
        raise not_found("deal")
    return present(row)


def get_deal(conn: Connection, deal_id: int) -> dict:
    """The deal with its organization, contact and timeline (R-API-05)."""
    from .activities import timeline

    deal = get_row(conn, deal_id)
    deal["organization"] = {"id": deal["organization_id"], "name": deal["organization_name"]}
    deal["contact"] = {"id": deal["contact_id"], "name": deal["contact_name"]} if deal["contact_id"] else None
    deal["timeline"] = timeline(conn, deal_id=deal_id)
    return deal


# ---------------------------------------------------------------- rules


def check_contact(conn: Connection, contact_id: int | None, organization_id: int) -> None:
    """The main contact must work at the deal's organization."""
    if contact_id is None:
        return
    org = conn.execute(select(contacts.c.organization_id).where(contacts.c.id == contact_id)).scalar()
    if org is None:
        raise bad_request("That contact doesn't exist. It may have been deleted.")
    if org != organization_id:
        raise bad_request("The main contact must work at the deal's organization.")


def check_organization(conn: Connection, organization_id: int) -> None:
    if conn.execute(select(organizations.c.id).where(organizations.c.id == organization_id)).scalar() is None:
        raise bad_request("That organization doesn't exist. It may have been deleted.")


def change_stage(
    conn: Connection,
    deal: Mapping,
    new_stage: str,
    *,
    probability: int | None = None,
    contact_id: int | None = None,
    close_date: date | None = None,
) -> dict:
    """Everything a stage change does (R-RULE-01 to R-RULE-04), from the board or the form.

    Returns the values to write to the deal and writes the timeline entry. A
    `probability` or `close_date` the user set alongside the change is kept.
    """
    values = {
        "stage": new_stage,
        "probability": USUAL_PROBABILITY[new_stage] if probability is None else probability,
        "furthest_stage": furthest(deal["furthest_stage"], new_stage),
    }
    if new_stage in CLOSED_STAGES:
        values["close_date"] = close_date or config.today()
    # Reopening leaves the close date as it is (Concern 7).
    conn.execute(
        insert(activities).values(
            type="stage_change",
            deal_id=deal["id"],
            contact_id=contact_id,
            description=f"Moved from {LABELS[deal['stage']]} to {LABELS[new_stage]}",
            from_stage=deal["stage"],
            to_stage=new_stage,
            occurred_at=config.now(),
        )
    )
    return values


def top_position(conn: Connection, stage: str) -> float:
    """A position above every card in the column (R-API-11)."""
    lowest = conn.execute(select(func.min(deals.c.position)).where(deals.c.stage == stage)).scalar()
    return 0.0 if lowest is None else lowest - 1.0


def renumber(conn: Connection, stage: str, *, skip: int | None = None) -> None:
    """Spread a column's positions out again: 1, 2, 3… in their current order."""
    ids = (
        conn.execute(
            select(deals.c.id)
            .where(deals.c.stage == stage, deals.c.id != (skip or 0))
            .order_by(deals.c.position, deals.c.id)
        )
        .scalars()
        .all()
    )
    if ids:
        conn.execute(
            update(deals).where(deals.c.id == bindparam("deal_id")).values(position=bindparam("new_position")),
            [{"deal_id": deal_id, "new_position": float(i)} for i, deal_id in enumerate(ids, start=1)],
        )


def position_between(conn: Connection, stage: str, deal_id: int, before_id: int | None, after_id: int | None) -> float:
    """A position just below `before_id` and just above `after_id`, in the `stage` column.

    `before_id` is the card that will sit above the moved card, `after_id` the one below.
    """

    def neighbour(other_id: int | None) -> float | None:
        if other_id is None:
            return None
        if other_id == deal_id:
            raise bad_request("A card can't be placed next to itself.")
        row = conn.execute(select(deals.c.stage, deals.c.position).where(deals.c.id == other_id)).first()
        if row is None or row.stage != stage:
            raise bad_request("The board has changed since it was loaded. Refresh the page and try again.")
        return row.position

    others = and_(deals.c.stage == stage, deals.c.id != deal_id)

    def next_below(position: float) -> float | None:
        return conn.execute(select(func.min(deals.c.position)).where(others, deals.c.position > position)).scalar()

    def next_above(position: float) -> float | None:
        return conn.execute(select(func.max(deals.c.position)).where(others, deals.c.position < position)).scalar()

    for attempt in range(2):
        above, below = neighbour(before_id), neighbour(after_id)
        if above is not None and below is not None:
            if below - above >= MIN_GAP:
                return (above + below) / 2
            if attempt:
                # After renumbering every position is distinct, so this order isn't the server's.
                raise bad_request("The board has changed since it was loaded. Refresh the page and try again.")
            # Too close together, or tied: spread the column out and try again.
            renumber(conn, stage, skip=deal_id)
            continue
        # Only one neighbour: step away from it, but never onto another card's position.
        if above is not None:
            other = next_below(above)
            return above + 1.0 if other is None else (above + other) / 2
        if below is not None:
            other = next_above(below)
            return below - 1.0 if other is None else (other + below) / 2
        return top_position(conn, stage)
    raise AssertionError("unreachable")


# ---------------------------------------------------------------- create, update, delete


def create_deal(conn: Connection, body: DealIn) -> dict:
    check_organization(conn, body.organization_id)
    check_contact(conn, body.contact_id, body.organization_id)
    values = body.model_dump()
    if values["probability"] is None:
        values["probability"] = USUAL_PROBABILITY[body.stage]
    if body.stage in CLOSED_STAGES and values["close_date"] is None:
        values["close_date"] = config.today()
    values["furthest_stage"] = furthest("new", body.stage)
    values["position"] = top_position(conn, body.stage)
    new_id = conn.execute(insert(deals).values(**values).returning(deals.c.id)).scalar_one()
    return get_row(conn, new_id)


def update_deal(conn: Connection, deal_id: int, body: DealPatch) -> dict:
    current = get_row(conn, deal_id)
    values = body.model_dump(exclude_unset=True)
    organization_id = values.get("organization_id", current["organization_id"])
    if organization_id != current["organization_id"]:
        check_organization(conn, organization_id)

    if "contact_id" in values:
        check_contact(conn, values["contact_id"], organization_id)
    elif organization_id != current["organization_id"] and current["contact_id"]:
        # R-RULE-11: a main contact who doesn't work at the new organization is cleared.
        works_there = conn.execute(
            select(contacts.c.id).where(
                contacts.c.id == current["contact_id"], contacts.c.organization_id == organization_id
            )
        ).first()
        if not works_there:
            values["contact_id"] = None
    contact_id = values.get("contact_id", current["contact_id"])

    new_stage = values.get("stage", current["stage"])
    if new_stage != current["stage"]:
        sent_close = values.get("close_date")
        # A close date the user changed in the same edit is kept; otherwise Won/Lost set today.
        kept_close = sent_close if "close_date" in values and sent_close != current["close_date"] else None
        values |= change_stage(
            conn,
            current,
            new_stage,
            probability=values.get("probability"),
            contact_id=contact_id,
            close_date=kept_close,
        )
        values["position"] = top_position(conn, new_stage)

    if values:
        conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))
    return get_row(conn, deal_id)


def move_deal(conn: Connection, deal_id: int, stage: str, before_id: int | None, after_id: int | None) -> dict:
    """Drag on the board: place the card and apply the stage change if the column changed (R-API-10)."""
    current = get_row(conn, deal_id)
    values: dict = {"position": position_between(conn, stage, deal_id, before_id, after_id)}
    if stage != current["stage"]:
        values |= change_stage(conn, current, stage, contact_id=current["contact_id"])
    conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))
    return get_row(conn, deal_id)


def _own_activities(deal_id: int):
    """Activities that go with the deal: those with no contact, and its stage changes (Concern 5)."""
    return and_(
        activities.c.deal_id == deal_id, or_(activities.c.contact_id.is_(None), activities.c.type == "stage_change")
    )


def delete_impact(conn: Connection, deal_id: int) -> dict:
    get_row(conn, deal_id)
    count = lambda cond: conn.execute(select(func.count()).select_from(activities).where(cond)).scalar_one()
    deleted = count(_own_activities(deal_id))
    staying = count(
        and_(activities.c.deal_id == deal_id, activities.c.contact_id.is_not(None), activities.c.type != "stage_change")
    )
    parts = []
    if deleted:
        parts.append(f"{count_of(deleted, 'activity', 'activities')} will be deleted.")
    if staying:
        parts.append(
            f"{count_of(staying, 'activity stays', 'activities stay')} on {'its' if staying == 1 else 'their'} contact."
        )
    return {
        "can_delete": True,
        "message": " ".join(parts) or "Nothing else is affected.",
        "activities_deleted": deleted,
        "activities_kept": staying,
    }


def delete_deal(conn: Connection, deal_id: int) -> None:
    """R-RULE-09, in the caller's transaction (R-RULE-10)."""
    get_row(conn, deal_id)
    conn.execute(delete(activities).where(_own_activities(deal_id)))
    conn.execute(update(activities).where(activities.c.deal_id == deal_id).values(deal_id=None))
    conn.execute(delete(deals).where(deals.c.id == deal_id))


# ---------------------------------------------------------------- routes

EngineDep = Annotated[Engine, Depends(get_engine)]


@router.get("")
def list_route(
    engine: EngineDep,
    params: Annotated[ListParams, Depends()],
    stage: Stage | None = None,
    organization_id: int | None = None,
    contact_id: int | None = None,
    late: bool = Query(False),
) -> dict:
    with transaction(engine) as conn:
        return list_deals(conn, params, stage=stage, organization_id=organization_id, contact_id=contact_id, late=late)


@router.post("", status_code=201)
def create_route(body: DealIn, engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return create_deal(conn, body)


@router.get("/{deal_id}")
def get_route(deal_id: int, engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return get_deal(conn, deal_id)


@router.patch("/{deal_id}")
def update_route(deal_id: int, body: DealPatch, engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return update_deal(conn, deal_id, body)


@router.get("/{deal_id}/delete-impact")
def delete_impact_route(deal_id: int, engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return delete_impact(conn, deal_id)


@router.delete("/{deal_id}", status_code=204)
def delete_route(deal_id: int, engine: EngineDep) -> Response:
    with transaction(engine) as conn:
        delete_deal(conn, deal_id)
    return Response(status_code=204)
