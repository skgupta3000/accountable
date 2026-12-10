"""The four tables, their constraints and indexes (R-DATA-01 to R-DATA-08)."""

from datetime import date

import pytest
from sqlalchemy import DateTime, Enum, insert, inspect, select
from sqlalchemy.exc import IntegrityError

from accountable import config
from accountable.crm import stages
from accountable.crm.tables import activities, contacts, deals, organizations
from accountable.db import UTCDateTime


def columns(engine, table):
    return {c["name"]: c for c in inspect(engine).get_columns(table)}


def test_four_tables(engine):
    assert set(inspect(engine).get_table_names()) == {"organizations", "contacts", "deals", "activities"}


@pytest.mark.parametrize(
    "table, expected",
    [
        ("organizations", {"id": False, "name": False, "website": True, "industry": True, "notes": True}),
        (
            "contacts",
            {
                "id": False,
                "name": False,
                "email": True,
                "phone": True,
                "job_title": True,
                "organization_id": False,
                "status": False,
            },
        ),
        (
            "deals",
            {
                "id": False,
                "name": False,
                "organization_id": False,
                "contact_id": True,
                "stage": False,
                "furthest_stage": False,
                "value": False,
                "probability": False,
                "close_date": True,
                "position": False,
            },
        ),
        (
            "activities",
            {
                "id": False,
                "type": False,
                "contact_id": True,
                "deal_id": True,
                "description": False,
                "occurred_at": False,
                "follow_up_date": True,
                "follow_up_done": False,
                "from_stage": True,
                "to_stage": True,
            },
        ),
    ],
)
def test_columns_and_required_fields(engine, table, expected):
    cols = columns(engine, table)
    for name, nullable in expected.items():
        assert name in cols, name
        assert cols[name]["nullable"] is nullable, name
    assert cols["created_at"]["nullable"] is False
    assert cols["updated_at"]["nullable"] is False


def test_types():
    assert str(deals.c.value.type) == "BIGINT"  # integer cents
    assert str(deals.c.probability.type) == "INTEGER"
    assert str(deals.c.close_date.type) == "DATE"
    assert str(deals.c.position.type) == "FLOAT"
    occurred_at = activities.c.occurred_at.type
    assert isinstance(occurred_at, UTCDateTime)
    stored_as = occurred_at.impl
    assert isinstance(stored_as, DateTime) and stored_as.timezone is True
    assert set(enum_values(contacts.c.status)) == {"lead", "qualified", "customer"}
    assert enum_values(deals.c.stage) == list(stages.STAGES)
    assert enum_values(deals.c.furthest_stage) == list(stages.OPEN_STAGES)
    assert set(enum_values(activities.c.type)) == {"note", "call", "email", "stage_change"}


def enum_values(column) -> list[str]:
    assert isinstance(column.type, Enum)
    return list(column.type.enums)


def test_foreign_keys_and_delete_behaviour(engine):
    fks = {
        (t, fk["constrained_columns"][0]): fk
        for t in ("contacts", "deals", "activities")
        for fk in inspect(engine).get_foreign_keys(t)
    }
    assert fks[("contacts", "organization_id")]["options"].get("ondelete") == "RESTRICT"
    assert fks[("deals", "organization_id")]["options"].get("ondelete") == "RESTRICT"
    assert fks[("deals", "contact_id")]["options"].get("ondelete") == "SET NULL"
    assert fks[("activities", "contact_id")]["referred_table"] == "contacts"
    assert fks[("activities", "deal_id")]["referred_table"] == "deals"


def test_foreign_keys_are_switched_on(engine):
    with pytest.raises(IntegrityError), engine.begin() as conn:
        conn.execute(insert(contacts).values(name="Nobody", organization_id=999))


def test_defaults_and_timestamps(engine):
    with engine.begin() as conn:
        conn.execute(insert(organizations).values(id=1, name="Acme"))
        conn.execute(insert(contacts).values(id=1, name="Jane", organization_id=1))
        conn.execute(insert(deals).values(id=1, name="D", organization_id=1, value=100, probability=10))
        conn.execute(insert(activities).values(id=1, type="note", contact_id=1, description="x"))
        contact = conn.execute(select(contacts)).mappings().one()
        deal = conn.execute(select(deals)).mappings().one()
        activity = conn.execute(select(activities)).mappings().one()
    assert contact["status"] == "lead"
    assert deal["stage"] == "new" and deal["furthest_stage"] == "new"
    assert activity["follow_up_done"] is False
    assert activity["occurred_at"] == config.now()
    assert contact["created_at"] == contact["updated_at"] == config.now()


def test_contact_or_deal_check_constraint(engine):
    with pytest.raises(IntegrityError), engine.begin() as conn:
        conn.execute(insert(activities).values(type="note", description="orphan"))


def test_value_and_probability_checks(engine):
    with engine.begin() as conn:
        conn.execute(insert(organizations).values(id=1, name="Acme"))
    with pytest.raises(IntegrityError), engine.begin() as conn:
        conn.execute(insert(deals).values(name="D", organization_id=1, value=-1, probability=10))
    with pytest.raises(IntegrityError), engine.begin() as conn:
        conn.execute(insert(deals).values(name="D", organization_id=1, value=1, probability=101))
    with pytest.raises(IntegrityError), engine.begin() as conn:
        conn.execute(insert(deals).values(name="D", organization_id=1, value=1, probability=10, stage="maybe"))


def test_indexes(engine):
    def indexed(table):
        return {tuple(ix["column_names"]) for ix in inspect(engine).get_indexes(table)}

    assert {("name",)} <= indexed("organizations")
    assert {("organization_id",), ("name",), ("email",)} <= indexed("contacts")
    assert {("organization_id",), ("contact_id",), ("stage", "position"), ("name",)} <= indexed("deals")
    assert {("contact_id",), ("deal_id",), ("follow_up_date", "follow_up_done")} <= indexed("activities")


def test_usual_probabilities():
    assert stages.USUAL_PROBABILITY == {
        "new": 10,
        "qualified": 25,
        "proposal": 50,
        "negotiation": 75,
        "won": 100,
        "lost": 0,
    }


def test_furthest_stage_goes_up_never_down():
    assert stages.furthest("new", "proposal") == "proposal"
    assert stages.furthest("proposal", "qualified") == "proposal"
    assert stages.furthest("negotiation", "won") == "negotiation"
    assert stages.furthest("qualified", "lost") == "qualified"


def test_close_date_is_a_plain_date(engine):
    with engine.begin() as conn:
        conn.execute(insert(organizations).values(id=1, name="Acme"))
        conn.execute(
            insert(deals).values(name="D", organization_id=1, value=1, probability=10, close_date=date(2026, 12, 18))
        )
        assert conn.execute(select(deals.c.close_date)).scalar_one() == date(2026, 12, 18)
