"""Contacts (R-DATA-03, R-API-02, R-API-08, R-RULE-11, Concern 6)."""


def test_create_needs_name_and_organization(client, make):
    org = make.org()
    assert client.post("/api/contacts", json={"organization_id": org["id"]}).json()["detail"] == "Name is required."
    assert client.post("/api/contacts", json={"name": "Jane"}).json()["detail"] == "Organization is required."
    response = client.post("/api/contacts", json={"name": "Jane", "organization_id": org["id"]})
    assert response.status_code == 201


def test_status_defaults_to_lead(make):
    contact = make.contact(make.org())
    assert contact["status"] == "lead"


def test_row_includes_organization_name(client, make):
    org = make.org("Acme")
    make.contact(org, "Jane")
    row = client.get("/api/contacts").json()["items"][0]
    assert row["organization_name"] == "Acme"


def test_email_checked_only_when_given(client, make):
    org = make.org()
    assert (
        client.post("/api/contacts", json={"name": "A", "organization_id": org["id"], "email": ""}).status_code == 201
    )
    ok = client.post("/api/contacts", json={"name": "B", "organization_id": org["id"], "email": "b@acme.test"})
    assert ok.status_code == 201 and ok.json()["email"] == "b@acme.test"
    bad = client.post("/api/contacts", json={"name": "C", "organization_id": org["id"], "email": "c@acme"})
    assert bad.status_code == 422


def test_status_filter(client, make):
    org = make.org()
    make.contact(org, "Lead One")
    make.contact(org, "Qualified One", status="qualified")
    make.contact(org, "Customer One", status="customer")
    make.contact(org, "Customer Two", status="customer")
    names = lambda status: [r["name"] for r in client.get(f"/api/contacts?status={status}").json()["items"]]
    assert names("lead") == ["Lead One"]
    assert names("qualified") == ["Qualified One"]
    assert names("customer") == ["Customer One", "Customer Two"]
    assert client.get("/api/contacts").json()["total"] == 4


def test_organization_filter(client, make):
    a, b = make.org("A"), make.org("B")
    make.contact(a, "At A")
    make.contact(b, "At B")
    assert [r["name"] for r in client.get(f"/api/contacts?organization_id={a['id']}").json()["items"]] == ["At A"]


def test_options_list_for_pickers(client, make):
    a, b = make.org("A"), make.org("B")
    make.contact(a, "Zed at A")
    make.contact(b, "Amy at B")
    make.contact(a, "Bob at A")
    narrowed = client.get(f"/api/contacts/options?organization_id={a['id']}").json()
    assert [o["name"] for o in narrowed] == ["Bob at A", "Zed at A"]
    assert set(narrowed[0]) >= {"id", "name", "organization_id", "organization_name", "job_title"}
    preferred = client.get(f"/api/contacts/options?prefer_organization_id={b['id']}").json()
    assert [o["name"] for o in preferred] == ["Amy at B", "Bob at A", "Zed at A"]
    searched = client.get("/api/contacts/options?q=bob").json()
    assert [o["name"] for o in searched] == ["Bob at A"]


def test_record_has_organization_deals_and_timeline(client, make):
    org = make.org("Acme")
    jane = make.contact(org, "Jane")
    deal = make.deal(org, "Renewal", contact=jane)
    make.activity("Called Jane", type="call", contact=jane)
    make.activity("About renewal", contact=jane, deal=deal)
    record = client.get(f"/api/contacts/{jane['id']}").json()
    assert record["organization"] == {"id": org["id"], "name": "Acme"}
    assert [d["name"] for d in record["deals"]] == ["Renewal"]
    assert {a["description"] for a in record["timeline"]} == {"Called Jane", "About renewal"}


def test_changing_organization_clears_main_contact_on_their_deals(client, make):
    old, new = make.org("Old"), make.org("New")
    jane = make.contact(old, "Jane")
    first = make.deal(old, "First", contact=jane)
    second = make.deal(old, "Second", contact=jane)
    other = make.contact(old, "Other")
    untouched = make.deal(old, "Untouched", contact=other)
    response = client.patch(f"/api/contacts/{jane['id']}", json={"organization_id": new["id"]})
    assert response.status_code == 200 and response.json()["organization_name"] == "New"
    assert client.get(f"/api/deals/{first['id']}").json()["contact_id"] is None
    assert client.get(f"/api/deals/{second['id']}").json()["contact_id"] is None
    assert client.get(f"/api/deals/{untouched['id']}").json()["contact_id"] == other["id"]


def test_editing_other_fields_keeps_main_contact(client, make):
    org = make.org()
    jane = make.contact(org, "Jane")
    deal = make.deal(org, contact=jane)
    client.patch(f"/api/contacts/{jane['id']}", json={"job_title": "CEO", "organization_id": org["id"]})
    assert client.get(f"/api/deals/{deal['id']}").json()["contact_id"] == jane["id"]
