"""Activities: notes, calls and emails on contacts and deals, follow-ups, and the
read-only stage-change entries (Concern 5)."""

from datetime import date, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel, field_validator
from sqlalchemy import Connection, Engine, delete, func, insert, select, update

from .. import config
from ..db import get_engine, list_page, transaction
from ..errors import bad_request, conflict, not_found, required_text
from .listing import ListParams
from .tables import activities, contacts, deals

router = APIRouter(prefix="/activities", tags=["activities"])

UserType = Literal["note", "call", "email"]

READ_ONLY = "Stage changes are recorded by the app, so they can't be edited or deleted on their own."


# ---------------------------------------------------------------- models


def _aware(value: datetime | None) -> datetime | None:
    """A time with no time zone is taken as local time."""
    if value is not None and value.tzinfo is None:
        value = value.replace(tzinfo=config.local_tz())
    return value


class ActivityIn(BaseModel):
    type: UserType
    description: str
    contact_id: int | None = None
    deal_id: int | None = None
    occurred_at: datetime | None = None
    follow_up_date: date | None = None
    follow_up_done: bool = False

    _description = field_validator("description")(required_text)
    _occurred = field_validator("occurred_at")(_aware)


class ActivityPatch(BaseModel):
    """The same fields, each optional: only the ones sent change, and the required ones can't be cleared."""

    type: UserType | None = None
    description: str | None = None
    contact_id: int | None = None
    deal_id: int | None = None
    occurred_at: datetime | None = None
    follow_up_date: date | None = None
    follow_up_done: bool | None = None

    _description = field_validator("description")(required_text)
    _occurred = field_validator("occurred_at")(_aware)

    @field_validator("type", "follow_up_done")
    @classmethod
    def _not_null(cls, value, info):
        if value is None:
            raise ValueError(f"{'Type' if info.field_name == 'type' else 'Done'} is required.")
        return value


# ---------------------------------------------------------------- queries

ROW = (
    select(activities, contacts.c.name.label("contact_name"), deals.c.name.label("deal_name"))
    .outerjoin(contacts, contacts.c.id == activities.c.contact_id)
    .outerjoin(deals, deals.c.id == activities.c.deal_id)
)

NEWEST_FIRST = (activities.c.occurred_at.desc(), activities.c.id.desc())

SORTS = {
    "occurred_at": activities.c.occurred_at,
    "type": activities.c.type,
    "description": func.lower(activities.c.description),
    "follow_up_date": activities.c.follow_up_date,
}


def present(row) -> dict:
    item = dict(row)
    item["overdue"] = bool(
        item["follow_up_date"] and not item["follow_up_done"] and item["follow_up_date"] < config.today()
    )
    item["editable"] = item["type"] != "stage_change"
    return item


def timeline(conn: Connection, *, contact_id: int | None = None, deal_id: int | None = None) -> list[dict]:
    """A contact's or deal's activities, newest first."""
    query = ROW
    if contact_id is not None:
        query = query.where(activities.c.contact_id == contact_id)
    if deal_id is not None:
        query = query.where(activities.c.deal_id == deal_id)
    return [present(r) for r in conn.execute(query.order_by(*NEWEST_FIRST)).mappings()]


def list_activities(
    conn: Connection, params: ListParams, *, contact_id: int | None = None, deal_id: int | None = None
) -> dict:
    query = ROW
    if contact_id:
        query = query.where(activities.c.contact_id == contact_id)
    if deal_id:
        query = query.where(activities.c.deal_id == deal_id)
    page = list_page(
        conn,
        query,
        search=[activities.c.description, contacts.c.name, deals.c.name],
        sorts=SORTS,
        default_sort="occurred_at",
        default_direction="desc",
        tiebreak=activities.c.id,
        **params.as_kwargs(),
    )
    page["items"] = [present(r) for r in page["items"]]
    return page


def get_row(conn: Connection, activity_id: int) -> dict:
    row = conn.execute(ROW.where(activities.c.id == activity_id)).mappings().first()
    if row is None:
        raise not_found("activity")
    return present(row)


def _check_links(conn: Connection, contact_id: int | None, deal_id: int | None) -> None:
    if contact_id is None and deal_id is None:
        raise bad_request("Link the activity to a contact, a deal or both.")
    if (
        contact_id is not None
        and conn.execute(select(contacts.c.id).where(contacts.c.id == contact_id)).first() is None
    ):
        raise bad_request("That contact doesn't exist. It may have been deleted.")
    if deal_id is not None and conn.execute(select(deals.c.id).where(deals.c.id == deal_id)).first() is None:
        raise bad_request("That deal doesn't exist. It may have been deleted.")
    # A contact and a deal at different organizations is allowed (Concern 11).


def create_activity(conn: Connection, body: ActivityIn) -> dict:
    _check_links(conn, body.contact_id, body.deal_id)
    values = body.model_dump()
    values["occurred_at"] = values["occurred_at"] or config.now()
    new_id = conn.execute(insert(activities).values(**values).returning(activities.c.id)).scalar_one()
    return get_row(conn, new_id)


def update_activity(conn: Connection, activity_id: int, body: ActivityPatch) -> dict:
    current = get_row(conn, activity_id)
    if current["type"] == "stage_change":
        raise conflict(READ_ONLY)
    values = body.model_dump(exclude_unset=True)
    _check_links(conn, values.get("contact_id", current["contact_id"]), values.get("deal_id", current["deal_id"]))
    if "occurred_at" in values and values["occurred_at"] is None:
        del values["occurred_at"]  # "when it happened" can't be emptied
    if values:
        conn.execute(update(activities).where(activities.c.id == activity_id).values(**values))
    return get_row(conn, activity_id)


def delete_activity(conn: Connection, activity_id: int) -> None:
    current = get_row(conn, activity_id)
    if current["type"] == "stage_change":
        raise conflict(READ_ONLY)
    conn.execute(delete(activities).where(activities.c.id == activity_id))


# ---------------------------------------------------------------- routes

EngineDep = Annotated[Engine, Depends(get_engine)]


@router.get("")
def list_route(
    engine: EngineDep,
    params: Annotated[ListParams, Depends()],
    contact_id: int | None = None,
    deal_id: int | None = None,
) -> dict:
    with transaction(engine) as conn:
        return list_activities(conn, params, contact_id=contact_id, deal_id=deal_id)


@router.post("", status_code=201)
def create_route(body: ActivityIn, engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return create_activity(conn, body)


@router.get("/{activity_id}")
def get_route(activity_id: int, engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return get_row(conn, activity_id)


@router.patch("/{activity_id}")
def update_route(activity_id: int, body: ActivityPatch, engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return update_activity(conn, activity_id, body)


@router.delete("/{activity_id}", status_code=204)
def delete_route(activity_id: int, engine: EngineDep) -> Response:
    with transaction(engine) as conn:
        delete_activity(conn, activity_id)
    return Response(status_code=204)
