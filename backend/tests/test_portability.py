"""Queries stay portable, ready for Postgres (R-DATA-09)."""

import re
from pathlib import Path

from sqlalchemy import event
from sqlalchemy.dialects import postgresql
from sqlalchemy.sql import ClauseElement

import accountable

PACKAGE = Path(accountable.__file__).parent
SQLITE_ONLY = re.compile(r"\b(strftime|julianday|datetime\(|date\('now|PRAGMA|sqlite3|AUTOINCREMENT|GLOB)\b",
                         re.IGNORECASE)
RAW_SQL = re.compile(r"\btext\(|exec_driver_sql|\.execute\(\s*[\"']")


def sources():
    return [p for p in PACKAGE.rglob("*.py") if "__pycache__" not in p.parts]


def test_no_raw_sql_anywhere():
    offenders = [str(p) for p in sources() if p.name != "db.py" and RAW_SQL.search(p.read_text(encoding="utf-8"))]
    assert offenders == []


def test_sqlite_specific_code_only_in_db_py():
    offenders = []
    for path in sources():
        text = path.read_text(encoding="utf-8")
        if path.name != "db.py" and (SQLITE_ONLY.search(text) or 'dialect.name == "sqlite"' in text):
            offenders.append(path.name)
    assert offenders == []
    assert "PRAGMA foreign_keys=ON" in (PACKAGE / "db.py").read_text(encoding="utf-8")


def test_every_query_also_compiles_for_postgres(seeded_client, make):
    """Run every kind of request and compile each statement the app sent for PostgreSQL."""
    statements: list[ClauseElement] = []
    engine = seeded_client.app.state.engine

    @event.listens_for(engine, "before_execute")
    def capture(_conn, clause, *_args):
        if isinstance(clause, ClauseElement):
            statements.append(clause)

    c = seeded_client
    for path in ("organizations", "contacts", "deals", "activities"):
        c.get(f"/api/{path}?q=a&sort=name&dir=desc&page=2")
        c.get(f"/api/{path}/1")
    for sort in ("organization", "contact", "stage", "expected", "close_date", "status", "contacts", "deals"):
        c.get(f"/api/deals?sort={sort}")
        c.get(f"/api/contacts?sort={sort}")
        c.get(f"/api/organizations?sort={sort}")
    c.get("/api/deals?late=true&stage=new&organization_id=1&contact_id=1")
    c.get("/api/contacts?status=lead&organization_id=1")
    c.get("/api/contacts/options?prefer_organization_id=1&q=a")
    c.get("/api/organizations/industries")
    c.get("/api/pipeline")
    c.get("/api/dashboard")
    org = c.post("/api/organizations", json={"name": "Portable"}).json()
    person = c.post("/api/contacts", json={"name": "P", "organization_id": org["id"]}).json()
    deal = c.post("/api/deals", json={"name": "D", "organization_id": org["id"], "value": 1,
                                      "contact_id": person["id"]}).json()
    c.post(f"/api/deals/{deal['id']}/move", json={"stage": "proposal", "after_id": None})
    c.patch(f"/api/deals/{deal['id']}", json={"stage": "won", "organization_id": 1})
    note = c.post("/api/activities", json={"type": "note", "description": "x", "contact_id": person["id"],
                                           "deal_id": deal["id"]}).json()
    c.patch(f"/api/activities/{note['id']}", json={"follow_up_done": True})
    c.patch(f"/api/contacts/{person['id']}", json={"organization_id": 1})
    for kind, record in (("deals", deal), ("contacts", person), ("organizations", org)):
        c.get(f"/api/{kind}/{record['id']}/delete-impact")
        c.delete(f"/api/{kind}/{record['id']}")
    c.delete("/api/organizations/1")

    assert len(statements) > 60
    dialect = postgresql.dialect()
    for statement in statements:
        statement.compile(dialect=dialect)  # raises if anything can't be expressed for Postgres
