"""Contacts: request models, queries and routes, the options list for pickers and
the rule for a contact moving to another organization."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Response
from pydantic import BaseModel, field_validator
from sqlalchemy import Connection, Engine, and_, case, delete, func, insert, select, update

from ..db import get_engine, list_page, transaction
from ..errors import bad_request, count_of, not_found, optional_email, optional_text, required_text
from . import deals as deals_module
from .listing import ListParams
from .tables import activities, contacts, deals, organizations

router = APIRouter(prefix="/contacts", tags=["contacts"])

Status = Literal["lead", "qualified", "customer"]


# ---------------------------------------------------------------- models


class ContactIn(BaseModel):
    name: str
    organization_id: int
    email: str | None = None
    phone: str | None = None
    job_title: str | None = None
    status: Status = "lead"

    _name = field_validator("name")(required_text)
    _email = field_validator("email")(optional_email)
    _optional = field_validator("phone", "job_title")(optional_text)


class ContactPatch(BaseModel):
    """The same fields, each optional: only the ones sent change, and the required ones can't be cleared."""

    name: str | None = None
    organization_id: int | None = None
    email: str | None = None
    phone: str | None = None
    job_title: str | None = None
    status: Status | None = None

    _name = field_validator("name")(required_text)
    _email = field_validator("email")(optional_email)
    _optional = field_validator("phone", "job_title")(optional_text)

    @field_validator("organization_id", "status")
    @classmethod
    def _not_null(cls, value, info):
        if value is None:
            raise ValueError(f"{'Organization' if info.field_name == 'organization_id' else 'Status'} is required.")
        return value


# ---------------------------------------------------------------- queries

ROW = select(contacts, organizations.c.name.label("organization_name")).join(
    organizations, organizations.c.id == contacts.c.organization_id
)

SORTS = {
    "name": func.lower(contacts.c.name),
    "organization": func.lower(organizations.c.name),
    "job_title": func.lower(contacts.c.job_title),
    "email": func.lower(contacts.c.email),
    "phone": contacts.c.phone,
    "status": case({"lead": 1, "qualified": 2, "customer": 3}, value=contacts.c.status),
    "created_at": contacts.c.created_at,
}


def list_contacts(
    conn: Connection, params: ListParams, *, status: str | None = None, organization_id: int | None = None
) -> dict:
    query = ROW
    if status:
        query = query.where(contacts.c.status == status)
    if organization_id:
        query = query.where(contacts.c.organization_id == organization_id)
    return list_page(
        conn,
        query,
        search=[contacts.c.name, contacts.c.email, contacts.c.phone, contacts.c.job_title, organizations.c.name],
        sorts=SORTS,
        default_sort="name",
        tiebreak=contacts.c.id,
        **params.as_kwargs(),
    )


def options(
    conn: Connection,
    *,
    organization_id: int | None = None,
    prefer_organization_id: int | None = None,
    q: str | None = None,
    limit: int = 50,
) -> list[dict]:
    """A short list for pickers (R-API-08).

    `organization_id` keeps only that organization's contacts (the deal form).
    `prefer_organization_id` lists that organization's contacts first (the activity form, Concern 11).
    """
    query = select(
        contacts.c.id,
        contacts.c.name,
        contacts.c.job_title,
        contacts.c.organization_id,
        organizations.c.name.label("organization_name"),
    ).join(organizations, organizations.c.id == contacts.c.organization_id)
    if organization_id:
        query = query.where(contacts.c.organization_id == organization_id)
    if q and q.strip():
        term = q.strip().lower()
        query = query.where(
            func.lower(contacts.c.name).contains(term, autoescape=True)
            | func.lower(organizations.c.name).contains(term, autoescape=True)
        )
    order = [func.lower(contacts.c.name), contacts.c.id]
    if prefer_organization_id:
        order.insert(0, case((contacts.c.organization_id == prefer_organization_id, 0), else_=1))
    return [dict(r) for r in conn.execute(query.order_by(*order).limit(limit)).mappings()]


def get_row(conn: Connection, contact_id: int) -> dict:
    row = conn.execute(ROW.where(contacts.c.id == contact_id)).mappings().first()
    if row is None:
        raise not_found("contact")
    return dict(row)


def get_contact(conn: Connection, contact_id: int) -> dict:
    """The contact with their organization, deals and timeline (R-API-05)."""
    from .activities import timeline

    contact = get_row(conn, contact_id)
    contact["organization"] = {"id": contact["organization_id"], "name": contact["organization_name"]}
    contact["deals"] = deals_module.deal_rows(
        conn,
        deals_module.DEAL_ROW.where(deals.c.contact_id == contact_id).order_by(
            deals.c.created_at.desc(), deals.c.id.desc()
        ),
    )
    contact["timeline"] = timeline(conn, contact_id=contact_id)
    return contact


def check_organization(conn: Connection, organization_id: int) -> None:
    if conn.execute(select(organizations.c.id).where(organizations.c.id == organization_id)).scalar() is None:
        raise bad_request("That organization doesn't exist. It may have been deleted.")


def create_contact(conn: Connection, body: ContactIn) -> dict:
    check_organization(conn, body.organization_id)
    new_id = conn.execute(insert(contacts).values(**body.model_dump()).returning(contacts.c.id)).scalar_one()
    return get_row(conn, new_id)


def update_contact(conn: Connection, contact_id: int, body: ContactPatch) -> dict:
    current = get_row(conn, contact_id)
    values = body.model_dump(exclude_unset=True)
    new_org = values.get("organization_id", current["organization_id"])
    if new_org != current["organization_id"]:
        check_organization(conn, new_org)
        # R-RULE-11 / Concern 6: deals at another organization lose them as main contact.
        conn.execute(
            update(deals)
            .where(deals.c.contact_id == contact_id, deals.c.organization_id != new_org)
            .values(contact_id=None)
        )
    if values:
        conn.execute(update(contacts).where(contacts.c.id == contact_id).values(**values))
    return get_row(conn, contact_id)


def delete_impact(conn: Connection, contact_id: int) -> dict:
    get_row(conn, contact_id)
    count = lambda cond: conn.execute(select(func.count()).select_from(cond[0]).where(cond[1])).scalar_one()
    losing = count((deals, deals.c.contact_id == contact_id))
    deleted = count((activities, and_(activities.c.contact_id == contact_id, activities.c.deal_id.is_(None))))
    staying = count((activities, and_(activities.c.contact_id == contact_id, activities.c.deal_id.is_not(None))))
    parts = []
    if losing:
        parts.append(f"{count_of(losing, 'deal', 'deals')} will lose {'its' if losing == 1 else 'their'} main contact.")
    if deleted:
        parts.append(f"{count_of(deleted, 'activity', 'activities')} will be deleted.")
    if staying:
        parts.append(
            f"{count_of(staying, 'activity stays', 'activities stay')} on {'its' if staying == 1 else 'their'} deal."
        )
    return {
        "can_delete": True,
        "message": " ".join(parts) or "Nothing else is affected.",
        "deals_losing_contact": losing,
        "activities_deleted": deleted,
        "activities_kept": staying,
    }


def delete_contact(conn: Connection, contact_id: int) -> None:
    """R-RULE-08, in the caller's transaction (R-RULE-10)."""
    get_row(conn, contact_id)
    conn.execute(update(deals).where(deals.c.contact_id == contact_id).values(contact_id=None))
    conn.execute(delete(activities).where(activities.c.contact_id == contact_id, activities.c.deal_id.is_(None)))
    conn.execute(update(activities).where(activities.c.contact_id == contact_id).values(contact_id=None))
    conn.execute(delete(contacts).where(contacts.c.id == contact_id))


# ---------------------------------------------------------------- routes

EngineDep = Annotated[Engine, Depends(get_engine)]


@router.get("")
def list_route(
    engine: EngineDep,
    params: Annotated[ListParams, Depends()],
    status: Status | None = None,
    organization_id: int | None = None,
) -> dict:
    with transaction(engine) as conn:
        return list_contacts(conn, params, status=status, organization_id=organization_id)


@router.get("/options")
def options_route(
    engine: EngineDep,
    organization_id: int | None = None,
    prefer_organization_id: int | None = None,
    q: str | None = None,
    limit: int = Query(50, ge=1, le=200),
) -> list[dict]:
    with transaction(engine) as conn:
        return options(
            conn, organization_id=organization_id, prefer_organization_id=prefer_organization_id, q=q, limit=limit
        )


@router.post("", status_code=201)
def create_route(body: ContactIn, engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return create_contact(conn, body)


@router.get("/{contact_id}")
def get_route(contact_id: int, engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return get_contact(conn, contact_id)


@router.patch("/{contact_id}")
def update_route(contact_id: int, body: ContactPatch, engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return update_contact(conn, contact_id, body)


@router.get("/{contact_id}/delete-impact")
def delete_impact_route(contact_id: int, engine: EngineDep) -> dict:
    with transaction(engine) as conn:
        return delete_impact(conn, contact_id)


@router.delete("/{contact_id}", status_code=204)
def delete_route(contact_id: int, engine: EngineDep) -> Response:
    with transaction(engine) as conn:
        delete_contact(conn, contact_id)
    return Response(status_code=204)
