"""Organizations (R-DATA-02, R-API-04 to R-API-06)."""


def test_create_needs_only_a_name(client):
    response = client.post("/api/organizations", json={"name": "  Acme Ltd  "})
    assert response.status_code == 201
    org = response.json()
    assert org["name"] == "Acme Ltd"
    assert org["website"] is None and org["industry"] is None and org["notes"] is None
    assert org["created_at"].endswith("Z") or org["created_at"].endswith("+00:00")


def test_optional_fields_are_kept_and_blanks_become_empty(client):
    org = client.post(
        "/api/organizations",
        json={
            "name": "Acme",
            "website": "https://acme.test",
            "industry": "Software",
            "notes": "  ",
        },
    ).json()
    assert org["website"] == "https://acme.test" and org["industry"] == "Software" and org["notes"] is None


def test_read_with_contacts_and_deals(client, make):
    org = make.org()
    jane = make.contact(org, "Jane Doe", job_title="CFO", status="customer")
    make.contact(org, "Adam Smith")
    make.deal(org, "Renewal", contact=jane)
    other = make.org("Other")
    make.contact(other, "Not Here")
    record = client.get(f"/api/organizations/{org['id']}").json()
    assert [c["name"] for c in record["contacts"]] == ["Adam Smith", "Jane Doe"]
    assert record["contacts"][1]["job_title"] == "CFO" and record["contacts"][1]["status"] == "customer"
    assert [d["name"] for d in record["deals"]] == ["Renewal"]
    assert record["deals"][0]["contact_name"] == "Jane Doe"
    assert record["contact_count"] == 2 and record["deal_count"] == 1


def test_update(client, make):
    org = make.org()
    updated = client.patch(f"/api/organizations/{org['id']}", json={"industry": "Retail"}).json()
    assert updated["industry"] == "Retail" and updated["name"] == "Acme Ltd"
    response = client.patch(f"/api/organizations/{org['id']}", json={"name": ""})
    assert response.status_code == 422 and response.json()["detail"] == "Name is required."


def test_list_rows_include_contact_and_deal_counts(client, make):
    acme = make.org("Acme")
    make.contact(acme)
    make.contact(acme, "Second")
    make.deal(acme)
    make.org("Empty")
    rows = {r["name"]: r for r in client.get("/api/organizations").json()["items"]}
    assert (rows["Acme"]["contact_count"], rows["Acme"]["deal_count"]) == (2, 1)
    assert (rows["Empty"]["contact_count"], rows["Empty"]["deal_count"]) == (0, 0)


def test_industry_suggestions_come_from_existing_values(client, make):
    make.org("A", industry="Retail")
    make.org("B", industry="Software")
    make.org("C", industry="Retail")
    make.org("D")
    assert client.get("/api/organizations/industries").json() == ["Retail", "Software"]
