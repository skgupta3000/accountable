"""Database engine, metadata, transactions and the shared list helper.

This is the only file with SQLite-specific code (R-DATA-09). Everything else
uses portable SQLAlchemy Core, so moving to Postgres is a configuration change.
"""

from collections.abc import Iterator, Mapping, Sequence
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import Request
from sqlalchemy import (
    Connection,
    DateTime,
    Engine,
    MetaData,
    Select,
    create_engine,
    event,
    func,
    or_,
    select,
)
from sqlalchemy.sql.elements import ColumnElement
from sqlalchemy.types import TypeDecorator

metadata = MetaData(
    naming_convention={
        "ix": "ix_%(table_name)s_%(column_0_N_name)s",
        "uq": "uq_%(table_name)s_%(column_0_N_name)s",
        "ck": "ck_%(table_name)s_%(constraint_name)s",
        "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
        "pk": "pk_%(table_name)s",
    }
)


class UTCDateTime(TypeDecorator):
    """A timestamp stored in UTC and always returned time-zone aware (Concern 10)."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("Timestamps must be time-zone aware")
        value = value.astimezone(timezone.utc)
        # SQLite has no time zone type, so it stores the UTC time as it is.
        return value.replace(tzinfo=None) if dialect.name == "sqlite" else value

    def process_result_value(self, value: datetime | None, dialect) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)


def make_engine(path: Path) -> Engine:
    """An engine for the SQLite file at `path`, with foreign keys switched on."""
    path.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(f"sqlite:///{path.as_posix()}")

    @event.listens_for(engine, "connect")
    def _sqlite_settings(dbapi_connection, _record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    return engine


@contextmanager
def transaction(engine: Engine) -> Iterator[Connection]:
    """One transaction: committed if the block finishes, rolled back if it raises."""
    with engine.begin() as conn:
        yield conn


def get_engine(request: Request) -> Engine:
    """FastAPI dependency: the app's engine."""
    return request.app.state.engine


def list_page(
    conn: Connection,
    query: Select,
    *,
    q: str | None,
    search: Sequence[ColumnElement],
    sorts: Mapping[str, ColumnElement],
    sort: str | None,
    direction: str | None,
    default_sort: str,
    default_direction: str = "asc",
    tiebreak: ColumnElement,
    page: int = 1,
    page_size: int = 50,
) -> dict[str, Any]:
    """Search, sort and page a query in SQL. Returns `{items, total, page, page_size}`.

    `search` columns are matched case-insensitively with "contains"; `sorts` maps
    the sort names the API accepts to column expressions.
    """
    term = (q or "").strip()
    if term:
        lowered = term.lower()
        query = query.where(or_(*(func.lower(col).contains(lowered, autoescape=True) for col in search)))

    total = conn.execute(select(func.count()).select_from(query.order_by(None).subquery())).scalar_one()

    key = sort if sort in sorts else default_sort
    descending = (direction or default_direction) == "desc"
    column = sorts[key]
    order = column.desc() if descending else column.asc()
    query = query.order_by(order.nulls_last(), tiebreak.desc() if descending else tiebreak.asc())

    page = max(page, 1)
    page_size = min(max(page_size, 1), 200)
    rows = conn.execute(query.limit(page_size).offset((page - 1) * page_size)).mappings().all()
    return {"items": [dict(r) for r in rows], "total": total, "page": page, "page_size": page_size}
