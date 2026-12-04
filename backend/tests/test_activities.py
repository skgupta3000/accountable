"""Activities (R-DATA-06, R-DATA-07, R-API-02, C5, C11)."""

from datetime import datetime, timedelta, timezone

from accountable import config


def test_needs_type_description_and_a_contact_or_deal(client, make):
    jane = make.contact(make.org())
    assert client.post("/api/activities", json={"description": "x", "contact_id": jane["id"]}).json()["detail"] == \
        "Type is required."
    assert client.post("/api/activities", json={"type": "note", "contact_id": jane["id"]}).json()["detail"] == \
        "Description is required."
    response = client.post("/api/activities", json={"type": "note", "description": "x"})
    assert response.status_code == 400
    assert response.json()["detail"] == "Link the activity to a contact, a deal or both."


def test_users_cant_create_stage_changes(client, make):
    jane = make.contact(make.org())
    response = client.post("/api/activities", json={"type": "stage_change", "description": "x",
                                                    "contact_id": jane["id"]})
    assert response.status_code == 422


def test_note_call_and_email_on_a_contact_or_deal(make):
    org = make.org()
    jane = make.contact(org)
    deal = make.deal(org)
    for kind in ("note", "call", "email"):
        assert make.activity(f"A {kind}", type=kind, contact=jane)["type"] == kind
        assert make.activity(f"A {kind}", type=kind, deal=deal)["deal_id"] == deal["id"]


def test_occurred_at_defaults_to_now(make):
    activity = make.activity(contact=make.contact(make.org()))
    assert activity["occurred_at"].startswith("2026-12-02T15:00:00")


def test_occurred_at_without_a_time_zone_is_local(make):
    activity = make.activity(contact=make.contact(make.org()), occurred_at="2026-12-01T09:00:00")
    assert activity["occurred_at"].startswith("2026-12-01T14:00:00")  # 9 am New York is 2 pm UTC


def test_can_link_both_including_a_contact_and_deal_at_different_organizations(client, make):
    acme, other = make.org("Acme"), make.org("Other")
    jane = make.contact(acme, "Jane")
    deal = make.deal(other, "Other deal")
    activity = make.activity("Call about the other deal", type="call", contact=jane, deal=deal)
    assert activity["contact_name"] == "Jane" and activity["deal_name"] == "Other deal"
    assert client.get(f"/api/contacts/{jane['id']}").json()["timeline"][0]["id"] == activity["id"]
    assert client.get(f"/api/deals/{deal['id']}").json()["timeline"][0]["id"] == activity["id"]


def test_timeline_newest_first(client, make):
    jane = make.contact(make.org())
    for day in (3, 1, 2):
        make.activity(f"Day {day}", contact=jane, occurred_at=f"2026-11-0{day}T10:00:00Z")
    timeline = client.get(f"/api/contacts/{jane['id']}").json()["timeline"]
    assert [a["description"] for a in timeline] == ["Day 3", "Day 2", "Day 1"]


def test_follow_up_and_done(client, make):
    jane = make.contact(make.org())
    activity = make.activity("Send pricing", contact=jane, follow_up_date="2026-11-30")
    assert activity["follow_up_done"] is False and activity["overdue"] is True
    done = client.patch(f"/api/activities/{activity['id']}", json={"follow_up_done": True}).json()
    assert done["follow_up_done"] is True and done["overdue"] is False
    upcoming = make.activity("Book demo", contact=jane, follow_up_date="2026-12-05")
    assert upcoming["overdue"] is False


def test_edit_and_delete_notes_calls_and_emails(client, make):
    org = make.org()
    jane = make.contact(org)
    deal = make.deal(org)
    activity = make.activity("First text", contact=jane)
    updated = client.patch(f"/api/activities/{activity['id']}",
                           json={"description": "Better text", "type": "call", "deal_id": deal["id"]}).json()
    assert (updated["description"], updated["type"], updated["deal_id"]) == ("Better text", "call", deal["id"])
    response = client.patch(f"/api/activities/{activity['id']}", json={"contact_id": None, "deal_id": None})
    assert response.status_code == 400
    assert client.delete(f"/api/activities/{activity['id']}").status_code == 204
    assert client.get(f"/api/activities/{activity['id']}").status_code == 404


def test_stage_change_entries_cant_be_edited_or_deleted_on_their_own(client, make):
    deal = make.deal(make.org())
    client.post(f"/api/deals/{deal['id']}/move", json={"stage": "qualified"})
    entry = client.get(f"/api/deals/{deal['id']}").json()["timeline"][0]
    response = client.patch(f"/api/activities/{entry['id']}", json={"description": "Changed"})
    assert response.status_code == 409
    assert response.json()["detail"] == \
        "Stage changes are recorded by the app, so they can't be edited or deleted on their own."
    assert client.delete(f"/api/activities/{entry['id']}").status_code == 409
    assert client.get(f"/api/activities/{entry['id']}").json()["description"] == "Moved from New to Qualified"


def test_list_filters_by_contact_and_deal(client, make):
    org = make.org()
    jane, bob = make.contact(org, "Jane"), make.contact(org, "Bob")
    deal = make.deal(org)
    make.activity("Jane only", contact=jane)
    make.activity("Bob and deal", contact=bob, deal=deal)
    make.activity("Deal only", deal=deal)
    names = lambda q: sorted(a["description"] for a in client.get(f"/api/activities?{q}").json()["items"])  # noqa: E731
    assert names(f"contact_id={jane['id']}") == ["Jane only"]
    assert names(f"deal_id={deal['id']}") == ["Bob and deal", "Deal only"]
    assert client.get("/api/activities").json()["total"] == 3


def test_check_uses_local_today_for_overdue(make):
    jane = make.contact(make.org())
    activity = make.activity("Due today", contact=jane, follow_up_date="2026-12-02")
    assert activity["overdue"] is False
    config.set_now(datetime(2026, 12, 3, 4, 59, tzinfo=timezone.utc))  # still 2 Dec in New York
    assert make.client.get(f"/api/activities/{activity['id']}").json()["overdue"] is False
    config.set_now(datetime(2026, 12, 3, 5, 0, tzinfo=timezone.utc) + timedelta(minutes=1))
    assert make.client.get(f"/api/activities/{activity['id']}").json()["overdue"] is True
