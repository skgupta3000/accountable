"""Delete rules, each in one transaction (R-RULE-07 to R-RULE-10, R-API-07)."""

import pytest
from sqlalchemy import func, select

from accountable.crm import contacts as contacts_module
from accountable.crm.tables import activities, contacts, deals, organizations


def count(engine, table) -> int:
    with engine.connect() as conn:
        return conn.execute(select(func.count()).select_from(table)).scalar_one()


@pytest.fixture
def world(make):
    """Acme with Jane (main contact on two deals), Bob, and activities of every kind."""
    acme = make.org("Acme")
    jane, bob = make.contact(acme, "Jane"), make.contact(acme, "Bob")
    renewal = make.deal(acme, "Renewal", contact=jane)
    upgrade = make.deal(acme, "Upgrade", contact=jane)
    w = {
        "acme": acme,
        "jane": jane,
        "bob": bob,
        "renewal": renewal,
        "upgrade": upgrade,
        "jane_only": make.activity("Jane only", contact=jane),
        "jane_only_2": make.activity("Jane only 2", contact=jane),
        "jane_and_renewal": make.activity("Jane and renewal", contact=jane, deal=renewal),
        "renewal_only": make.activity("Renewal only", deal=renewal),
        "bob_and_renewal": make.activity("Bob and renewal", contact=bob, deal=renewal),
    }
    make.client.post(f"/api/deals/{renewal['id']}/move", json={"stage": "proposal"})  # stage change, Jane + renewal
    return w


def test_organization_with_contacts_or_deals_is_refused_and_lists_them(client, world):
    acme = world["acme"]
    response = client.delete(f"/api/organizations/{acme['id']}")
    assert response.status_code == 409
    body = response.json()
    assert body["detail"] == "Acme can't be deleted while it has 2 contacts and 2 deals. Move or delete them first."
    assert [c["name"] for c in body["contacts"]] == ["Bob", "Jane"]
    assert [d["name"] for d in body["deals"]] == ["Renewal", "Upgrade"]
    assert client.get(f"/api/organizations/{acme['id']}").status_code == 200


def test_organization_with_only_deals_is_refused(client, make):
    org = make.org("Solo")
    make.deal(org, "Only deal")
    response = client.delete(f"/api/organizations/{org['id']}")
    assert response.status_code == 409
    assert response.json()["detail"] == "Solo can't be deleted while it has 1 deal. Move or delete them first."


def test_empty_organization_is_deleted(client, make):
    org = make.org("Empty")
    assert client.get(f"/api/organizations/{org['id']}/delete-impact").json() == {
        "can_delete": True,
        "message": "Nothing else is affected.",
        "contacts": [],
        "deals": [],
    }
    assert client.delete(f"/api/organizations/{org['id']}").status_code == 204


def test_contact_delete(client, world, engine):
    jane = world["jane"]
    impact = client.get(f"/api/contacts/{jane['id']}/delete-impact").json()
    assert impact["message"] == (
        "2 deals will lose their main contact. 2 activities will be deleted. 2 activities stay on their deal."
    )
    assert client.delete(f"/api/contacts/{jane['id']}").status_code == 204

    for deal in ("renewal", "upgrade"):
        assert client.get(f"/api/deals/{world[deal]['id']}").json()["contact_id"] is None
    for gone in ("jane_only", "jane_only_2"):
        assert client.get(f"/api/activities/{world[gone]['id']}").status_code == 404
    kept = client.get(f"/api/activities/{world['jane_and_renewal']['id']}").json()
    assert kept["contact_id"] is None and kept["deal_id"] == world["renewal"]["id"]
    timeline = client.get(f"/api/deals/{world['renewal']['id']}").json()["timeline"]
    assert {a["description"] for a in timeline} == {
        "Moved from New to Proposal",
        "Jane and renewal",
        "Renewal only",
        "Bob and renewal",
    }
    assert count(engine, contacts) == 1


def test_deal_delete(client, world, engine):
    renewal = world["renewal"]
    impact = client.get(f"/api/deals/{renewal['id']}/delete-impact").json()
    assert impact["message"] == "2 activities will be deleted. 2 activities stay on their contact."
    assert client.delete(f"/api/deals/{renewal['id']}").status_code == 204

    assert client.get(f"/api/activities/{world['renewal_only']['id']}").status_code == 404
    for kept, person in (("jane_and_renewal", "jane"), ("bob_and_renewal", "bob")):
        activity = client.get(f"/api/activities/{world[kept]['id']}").json()
        assert activity["deal_id"] is None and activity["contact_id"] == world[person]["id"]
    jane_timeline = client.get(f"/api/contacts/{world['jane']['id']}").json()["timeline"]
    # Its stage changes go with it, even the one that was on Jane too (Concern 5).
    assert "Moved from New to Proposal" not in {a["description"] for a in jane_timeline}
    assert count(engine, deals) == 1


def test_singular_wording(client, make):
    org = make.org()
    jane = make.contact(org)
    deal = make.deal(org, contact=jane)
    make.activity("Alone", contact=jane)
    make.activity("Shared", contact=jane, deal=deal)
    assert client.get(f"/api/contacts/{jane['id']}/delete-impact").json()["message"] == (
        "1 deal will lose its main contact. 1 activity will be deleted. 1 activity stays on its deal."
    )


def test_impact_matches_what_happens(client, world, engine):
    jane = world["jane"]
    impact = client.get(f"/api/contacts/{jane['id']}/delete-impact").json()
    before = count(engine, activities)
    client.delete(f"/api/contacts/{jane['id']}")
    assert before - count(engine, activities) == impact["activities_deleted"]


def test_failure_part_way_leaves_nothing_changed(client, world, engine, monkeypatch):
    jane = world["jane"]
    real_delete = contacts_module.delete

    calls = {"n": 0}

    def failing_delete(table):
        calls["n"] += 1
        if table is contacts:
            raise RuntimeError("disk full")
        return real_delete(table)

    monkeypatch.setattr(contacts_module, "delete", failing_delete)
    before = {t.name: count(engine, t) for t in (organizations, contacts, deals, activities)}
    with pytest.raises(RuntimeError):
        client.delete(f"/api/contacts/{jane['id']}")
    assert calls["n"] >= 2  # it got past deleting activities
    assert {t.name: count(engine, t) for t in (organizations, contacts, deals, activities)} == before
    assert client.get(f"/api/deals/{world['renewal']['id']}").json()["contact_id"] == jane["id"]
