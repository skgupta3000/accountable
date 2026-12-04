"""The four CRM tables (R-DATA-01 to R-DATA-08).

Kept together so the area modules can import each other's tables without
circular imports.
"""

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Column,
    Date,
    Enum,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Table,
    Text,
    and_,
    or_,
)

from .. import config
from ..db import UTCDateTime, metadata
from .stages import OPEN_STAGES, STAGES

CONTACT_STATUSES = ("lead", "qualified", "customer")
ACTIVITY_TYPES = ("note", "call", "email", "stage_change")
USER_ACTIVITY_TYPES = ("note", "call", "email")


def _now():
    return config.now()


def _enum(values: tuple[str, ...], name: str) -> Enum:
    # Stored as text with a check constraint, so it works the same on SQLite and Postgres.
    return Enum(*values, name=name, native_enum=False, create_constraint=True, length=20)


def _timestamps() -> list[Column]:
    return [
        Column("created_at", UTCDateTime, nullable=False, default=_now),
        Column("updated_at", UTCDateTime, nullable=False, default=_now, onupdate=_now),
    ]


organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(200), nullable=False),
    Column("website", String(300)),
    Column("industry", String(100)),
    Column("notes", Text),
    *_timestamps(),
    Index(None, "name"),
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(200), nullable=False),
    Column("email", String(320)),
    Column("phone", String(50)),
    Column("job_title", String(200)),
    Column("organization_id", Integer, ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
    Column("status", _enum(CONTACT_STATUSES, "contact_status"), nullable=False, default="lead"),
    *_timestamps(),
    Index(None, "organization_id"),
    Index(None, "name"),
    Index(None, "email"),
    Index(None, "status"),
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(200), nullable=False),
    Column("organization_id", Integer, ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False),
    Column("contact_id", Integer, ForeignKey("contacts.id", ondelete="SET NULL")),
    Column("stage", _enum(STAGES, "deal_stage"), nullable=False, default="new"),
    Column("furthest_stage", _enum(OPEN_STAGES, "deal_furthest_stage"), nullable=False, default="new"),
    Column("value", BigInteger, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date),
    Column("position", Float, nullable=False, default=0.0),
    *_timestamps(),
    CheckConstraint(Column("value") >= 0, name="value_not_negative"),
    CheckConstraint(and_(Column("probability") >= 0, Column("probability") <= 100), name="probability_range"),
    Index(None, "organization_id"),
    Index(None, "contact_id"),
    Index(None, "stage", "position"),
    Index(None, "name"),
    Index(None, "close_date"),
)

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("type", _enum(ACTIVITY_TYPES, "activity_type"), nullable=False),
    Column("contact_id", Integer, ForeignKey("contacts.id")),
    Column("deal_id", Integer, ForeignKey("deals.id")),
    Column("description", Text, nullable=False),
    Column("occurred_at", UTCDateTime, nullable=False, default=_now),
    Column("follow_up_date", Date),
    Column("follow_up_done", Boolean, nullable=False, default=False),
    Column("from_stage", _enum(STAGES, "activity_from_stage")),
    Column("to_stage", _enum(STAGES, "activity_to_stage")),
    *_timestamps(),
    # R-DATA-07: an activity belongs to a contact, a deal or both.
    CheckConstraint(
        or_(Column("contact_id").is_not(None), Column("deal_id").is_not(None)), name="contact_or_deal"
    ),
    Index(None, "contact_id"),
    Index(None, "deal_id"),
    Index(None, "follow_up_date", "follow_up_done"),
    Index(None, "occurred_at"),
)
