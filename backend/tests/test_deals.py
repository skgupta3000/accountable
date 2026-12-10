"""Deals (R-DATA-04, R-RULE-05, R-RULE-06, R-RULE-11)."""

from datetime import UTC, date, timedelta

from accountable import config


def test_create_needs_name_organization_and_value(client, make):
    org = make.org()
    assert (
        client.post("/api/deals", json={"organization_id": org["id"], "value": 1}).json()["detail"]
        == "Name is required."
    )
    assert client.post("/api/deals", json={"name": "D", "value": 1}).json()["detail"] == "Organization is required."
    assert (
        client.post("/api/deals", json={"name": "D", "organization_id": org["id"]}).json()["detail"]
        == "Value is required."
    )
    deal = client.post("/api/deals", json={"name": "D", "organization_id": org["id"], "value": 0}).json()
    assert deal["stage"] == "new" and deal["probability"] == 10 and deal["contact_id"] is None
    assert deal["furthest_stage"] == "new" and deal["close_date"] is None


def test_new_deal_at_a_stage_takes_its_usual_probability(make):
    org = make.org()
    assert make.deal(org, stage="proposal")["probability"] == 50
    assert make.deal(org, stage="proposal", probability=40)["probability"] == 40
    proposal = make.deal(org, stage="negotiation")
    assert proposal["furthest_stage"] == "negotiation"


def test_new_deal_at_won_gets_todays_close_date(make):
    deal = make.deal(make.org(), stage="won")
    assert deal["close_date"] == config.today().isoformat() and deal["probability"] == 100


def test_main_contact_must_work_at_the_deals_organization(client, make):
    acme, other = make.org("Acme"), make.org("Other")
    outsider = make.contact(other, "Outsider")
    response = client.post(
        "/api/deals", json={"name": "D", "organization_id": acme["id"], "value": 1, "contact_id": outsider["id"]}
    )
    assert response.status_code == 400
    assert response.json()["detail"] == "The main contact must work at the deal's organization."
    deal = make.deal(acme)
    response = client.patch(f"/api/deals/{deal['id']}", json={"contact_id": outsider["id"]})
    assert response.status_code == 400


def test_changing_organization_clears_a_contact_who_doesnt_work_there(client, make):
    acme, other = make.org("Acme"), make.org("Other")
    jane = make.contact(acme, "Jane")
    deal = make.deal(acme, contact=jane)
    updated = client.patch(f"/api/deals/{deal['id']}", json={"organization_id": other["id"]}).json()
    assert updated["organization_id"] == other["id"] and updated["contact_id"] is None


def test_changing_organization_and_contact_together(client, make):
    acme, other = make.org("Acme"), make.org("Other")
    jane, bob = make.contact(acme, "Jane"), make.contact(other, "Bob")
    deal = make.deal(acme, contact=jane)
    updated = client.patch(
        f"/api/deals/{deal['id']}", json={"organization_id": other["id"], "contact_id": bob["id"]}
    ).json()
    assert updated["contact_id"] == bob["id"] and updated["contact_name"] == "Bob"


def test_is_late_only_when_open_and_past_close_date(client, make):
    org = make.org()
    today = config.today()
    yesterday = (today - timedelta(days=1)).isoformat()
    late = make.deal(org, "Late", close_date=yesterday)
    due_today = make.deal(org, "Today", close_date=today.isoformat())
    no_date = make.deal(org, "No date")
    won = make.deal(org, "Won", stage="won", close_date=yesterday)
    lost = make.deal(org, "Lost", stage="lost", close_date=yesterday)
    assert late["is_late"] is True
    assert due_today["is_late"] is False
    assert no_date["is_late"] is False
    assert won["is_late"] is False and lost["is_late"] is False
    late_ids = [d["id"] for d in client.get("/api/deals?late=true").json()["items"]]
    assert late_ids == [late["id"]]


def test_late_changes_with_the_date(make):
    deal = make.deal(make.org(), close_date="2026-12-02")
    assert deal["is_late"] is False
    from datetime import datetime

    config.set_now(datetime(2026, 12, 3, 15, 0, tzinfo=UTC))
    assert make.client.get(f"/api/deals/{deal['id']}").json()["is_late"] is True


def test_expected_revenue_is_value_times_probability(client, make):
    org = make.org()
    deal = make.deal(org, value=2_000_000, stage="proposal")
    assert deal["expected"] == 1_000_000
    deal = client.patch(f"/api/deals/{deal['id']}", json={"probability": 35}).json()
    assert deal["expected"] == 700_000


def test_deal_row_has_what_the_table_needs(client, make):
    org = make.org("Acme")
    jane = make.contact(org, "Jane")
    make.deal(org, "Renewal", contact=jane, close_date=date(2027, 1, 15).isoformat())
    row = client.get("/api/deals").json()["items"][0]
    for key in (
        "name",
        "organization_name",
        "contact_name",
        "stage",
        "value",
        "probability",
        "expected",
        "close_date",
        "is_late",
    ):
        assert key in row
    assert row["organization_name"] == "Acme" and row["contact_name"] == "Jane"


def test_record_has_organization_contact_and_timeline(client, make):
    org = make.org("Acme")
    jane = make.contact(org, "Jane")
    deal = make.deal(org, "Renewal", contact=jane)
    make.activity("Kick-off", deal=deal)
    record = client.get(f"/api/deals/{deal['id']}").json()
    assert record["organization"] == {"id": org["id"], "name": "Acme"}
    assert record["contact"] == {"id": jane["id"], "name": "Jane"}
    assert [a["description"] for a in record["timeline"]] == ["Kick-off"]


def test_value_cant_be_negative_or_cleared(client, make):
    deal = make.deal(make.org())
    assert client.patch(f"/api/deals/{deal['id']}", json={"value": -1}).status_code == 422
    assert client.patch(f"/api/deals/{deal['id']}", json={"value": None}).json()["detail"] == "Value is required."


def test_list_filters(client, make):
    a, b = make.org("A"), make.org("B")
    jane = make.contact(a, "Jane")
    make.deal(a, "One", contact=jane, stage="proposal")
    make.deal(a, "Two")
    make.deal(b, "Three", stage="proposal")
    names = lambda query: sorted(d["name"] for d in client.get(f"/api/deals?{query}").json()["items"])
    assert names("stage=proposal") == ["One", "Three"]
    assert names(f"organization_id={a['id']}") == ["One", "Two"]
    assert names(f"contact_id={jane['id']}") == ["One"]
