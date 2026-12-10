"""Organizations: request models, queries and routes."""

from typing import Annotated

from fastapi import APIRouter, Depends, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, field_validator
from sqlalchemy import Connection, Engine, delete, func, insert, select, update

from ..db import get_engine, list_page, transaction
from ..errors import not_found, optional_text, required_text
from . import deals as deals_module
from .listing import ListParams
from .tables import contacts, deals, organizations

router = APIRouter(prefix="/organizations", tags=["organizations"])


# ---------------------------------------------------------------- models


class OrganizationIn(BaseModel):
    name: str
    website: str | None = None
    industry: str | None = None
    notes: str | None = None

    _name = field_validator("name")(required_text)
    _optional = field_validator("website", "industry", "notes")(optional_text)


class OrganizationPatch(BaseModel):
    name: str | None = None
    website: str | None = None
    industry: str | None = None
    notes: str | None = None

    _name = field_validator("name")(required_text)
    _optional = field_validator("website", "industry", "notes")(optional_text)


# ---------------------------------------------------------------- queries

contact_count = (
    select(func.count())
    .where(contacts.c.organization_id == organizations.c.id)
    .scalar_subquery()
    .label("contact_count")
)
deal_count = (
    select(func.count()).where(deals.c.organization_id == organizations.c.id).scalar_subquery().label("deal_count")
)

ROW = select(organizations, contact_count, deal_count)

SORTS = {
    "name": func.lower(organizations.c.name),
    "industry": func.lower(organizations.c.industry),
    "website": func.lower(organizations.c.website),
    "contacts": contact_count,
    "deals": deal_count,
    "created_at": organizations.c.created_at,
}


def list_organizations(conn: Connection, params: ListParams) -> dict:
    return list_page(
        conn,
        ROW,
        search=[organizations.c.name, organizations.c.website, organizations.c.industry],
        sorts=SORTS,
        default_sort="name",
        tiebreak=organizations.c.id,
        **params.as_kwargs(),
    )


def get_row(conn: Connection, organization_id: int) -> dict:
    row = conn.execute(ROW.where(organizations.c.id == organization_id)).mappings().first()
    if row is None:
        raise not_found("organization")
    return dict(row)


def get_organization(conn: Connection, organization_id: int) -> dict:
    """The organization with its contacts and deals (R-API-05)."""
    org = get_row(conn, organization_id)
    people = conn.execute(
        select(
            contacts.c.id, contacts.c.name, contacts.c.email, contacts.c.phone, contacts.c.job_title, contacts.c.status
        )
        .where(contacts.c.organization_id == organization_id)
        .order_by(func.lower(contacts.c.name), contacts.c.id)
    ).mappings()
    org["contacts"] = [dict(p) for p in people]
    org["deals"] = deals_module.deal_rows(
        conn,
        deals_module.DEAL_ROW.where(deals.c.organization_id == organization_id).order_by(
            deals.c.created_at.desc(), deals.c.id.desc()
        ),
    )
    return org


def create_organization(conn: Connection, body: OrganizationIn) -> dict:
    new_id = conn.execute(insert(organizations).values(**body.model_dump()).returning(organizations.c.id)).scalar_one()
    return get_row(conn, new_id)


def update_organization(conn: Connection, organization_id: int, body: OrganizationPatch) -> dict:
    get_row(conn, organization_id)
    values = body.model_dump(exclude_unset=True)
    if values:
        conn.execute(update(organizations).where(organizations.c.id == organization_id).values(**values))
    return get_row(conn, organization_id)


def linked_records(conn: Connection, organization_id: int) -> tuple[list[dict], list[dict]]:
    people = conn.execute(
        select(contacts.c.id, contacts.c.name)
        .where(contacts.c.organization_id == organization_id)
        .order_by(func.lower(contacts.c.name))
    ).mappings()
    sales = conn.execute(
        select(deals.c.id, deals.c.name)
        .where(deals.c.organization_id == organization_id)
        .order_by(func.lower(deals.c.name))
    ).mappings()
    return [dict(p) for p in people], [dict(d) for d in sales]


def _blocked_message(org: dict, people: list, sales: list) -> str:
    parts = []
    if people:
        parts.append(f"{len(people)} contact" + ("s" if len(people) != 1 else ""))
    if sales:
        parts.append(f"{len(sales)} deal" + ("s" if len(sales) != 1 else ""))
    return f"{org['name']} can't be deleted while it has {' and '.join(parts)}. Move or delete them first."


def delete_impact(conn: Connection, organization_id: int) -> dict:
    org = get_row(conn, organization_id)
    people, sales = linked_records(conn, organization_id)
    if people or sales:
        return {
            "can_delete": False,
            "message": _blocked_message(org, people, sales),
            "contacts": people,
            "deals": sales,
        }
    return {"can_delete": True, "message": "Nothing else is affected.", "contacts": [], "deals": []}


def delete_organization(conn: Connection, organization_id: int) -> dict | None:
    """Deletes the organization, or returns what blocks it (R-RULE-07)."""
    impact = delete_impact(conn, organization_id)
    if not impact["can_delete"]:
        return impact
    conn.execute(delete(organizations).where(organizations.c.id == organization_id))
    return None


def industries(conn: Connection) -> list[str]:
    rows = conn.execute(
        select(organizations.c.industry)
        .where(organizations.c.industry.is_not(None))
        .distinct()
        .order_by(organizations.c.industry)
    ).scalars()
    return list(rows)


# ---------------------------------------------------------------- routes

EngineDep = Annotated[Engine, Depends(get_engine)]


@router.get("")
def list_route(engine: EngineDep, params: Annotated[ListParams, Depends()]) -> dict:
    with transaction(engine) as conn:
        return list_organizations(conn, params)


@router.get("/industries")
def industries_route(engine: EngineDep) -> list[str]:
    with transaction(engine) as conn:
        return industries(conn)


@router.post("", status_code=201)
def create_route(body: OrganizationIn, engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return create_organization(conn, body)


@router.get("/{organization_id}")
def get_route(organization_id: int, engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return get_organization(conn, organization_id)


@router.patch("/{organization_id}")
def update_route(organization_id: int, body: OrganizationPatch, engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return update_organization(conn, organization_id, body)


@router.get("/{organization_id}/delete-impact")
def delete_impact_route(organization_id: int, engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return delete_impact(conn, organization_id)


@router.delete("/{organization_id}", status_code=204)
def delete_route(organization_id: int, engine: EngineDep):
    with transaction(engine) as conn:
        blocked = delete_organization(conn, organization_id)
    if blocked:
        # R-RULE-07: refused, with the records that are in the way.
        return JSONResponse(
            status_code=409,
            content={
                "detail": blocked["message"],
                "contacts": blocked["contacts"],
                "deals": blocked["deals"],
            },
        )
    return Response(status_code=204)
