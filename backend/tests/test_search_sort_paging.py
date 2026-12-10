"""Search, sort and paging in SQL (R-API-02, R-API-03, R-TBL-02)."""

import pytest


def names(client, path):
    return [r["name"] for r in client.get(path).json()["items"]]


@pytest.fixture
def data(make):
    acme = make.org("Acme Robotics", website="https://acme.test", industry="Manufacturing")
    blue = make.org("Bluebird Foods", website="https://bluebird.test", industry="Retail")
    zed = make.contact(acme, "Zed Ortiz", email="zed@acme.test", phone="+1 555 0101", job_title="Buyer")
    amy = make.contact(
        blue, "Amy Chen", email="amy@bluebird.test", phone="+1 555 0199", job_title="Head of IT", status="customer"
    )
    make.deal(acme, "Warehouse scanners", value=500_000, contact=zed, close_date="2027-02-01", stage="proposal")
    make.deal(blue, "Store refresh", value=900_000, contact=amy, close_date="2026-12-20")
    make.deal(blue, "Loyalty app", value=100_000, close_date="2027-05-01", stage="negotiation")
    return {"acme": acme, "blue": blue}


@pytest.mark.parametrize(
    "q, expected",
    [
        ("acme", ["Acme Robotics"]),
        ("bluebird.test", ["Bluebird Foods"]),
        ("RETAIL", ["Bluebird Foods"]),
    ],
)
def test_organization_search(client, data, q, expected):
    assert names(client, f"/api/organizations?q={q}") == expected


@pytest.mark.parametrize(
    "q, expected",
    [
        ("zed", ["Zed Ortiz"]),
        ("amy@", ["Amy Chen"]),
        ("0199", ["Amy Chen"]),
        ("buyer", ["Zed Ortiz"]),
        ("bluebird", ["Amy Chen"]),
        ("robotics", ["Zed Ortiz"]),
    ],
)
def test_contact_search(client, data, q, expected):
    assert names(client, f"/api/contacts?q={q}") == expected


@pytest.mark.parametrize(
    "q, expected",
    [
        ("scanner", ["Warehouse scanners"]),
        ("bluebird", ["Loyalty app", "Store refresh"]),
        ("amy", ["Store refresh"]),
    ],
)
def test_deal_search(client, data, q, expected):
    assert sorted(names(client, f"/api/deals?q={q}")) == expected


def test_search_treats_wildcards_as_text(client, make):
    org = make.org("100% Fresh")
    make.org("100 Fresh")
    assert names(client, "/api/organizations?q=100%25") == ["100% Fresh"]
    assert names(client, "/api/organizations?q=_") == []
    assert org


@pytest.mark.parametrize(
    "path, sort, ascending",
    [
        ("organizations", "name", ["Acme Robotics", "Bluebird Foods"]),
        ("organizations", "industry", ["Acme Robotics", "Bluebird Foods"]),
        ("organizations", "website", ["Acme Robotics", "Bluebird Foods"]),
        ("organizations", "contacts", None),
        ("organizations", "deals", ["Acme Robotics", "Bluebird Foods"]),
        ("contacts", "name", ["Amy Chen", "Zed Ortiz"]),
        ("contacts", "organization", ["Zed Ortiz", "Amy Chen"]),
        ("contacts", "job_title", ["Zed Ortiz", "Amy Chen"]),
        ("contacts", "email", ["Amy Chen", "Zed Ortiz"]),
        ("contacts", "phone", ["Zed Ortiz", "Amy Chen"]),
        ("contacts", "status", ["Zed Ortiz", "Amy Chen"]),
        ("deals", "name", ["Loyalty app", "Store refresh", "Warehouse scanners"]),
        ("deals", "organization", None),
        ("deals", "contact", ["Store refresh", "Warehouse scanners", "Loyalty app"]),
        ("deals", "stage", None),
        ("deals", "value", ["Loyalty app", "Warehouse scanners", "Store refresh"]),
        ("deals", "probability", ["Store refresh", "Warehouse scanners", "Loyalty app"]),
        ("deals", "expected", ["Loyalty app", "Store refresh", "Warehouse scanners"]),
        ("deals", "close_date", ["Store refresh", "Warehouse scanners", "Loyalty app"]),
    ],
)
def test_every_sortable_column_sorts_both_ways(client, data, path, sort, ascending):
    up = names(client, f"/api/{path}?sort={sort}&dir=asc")
    down = names(client, f"/api/{path}?sort={sort}&dir=desc")
    if ascending is not None:
        assert up == ascending
        # Empty values stay at the end either way; everything else flips.
        if path != "deals" or sort != "contact":
            assert down == list(reversed(ascending))
    assert sorted(up) == sorted(down)


def test_deal_stage_sorts_in_pipeline_order(client, data):
    rows = client.get("/api/deals?sort=stage&dir=asc").json()["items"]
    assert [r["stage"] for r in rows] == ["new", "proposal", "negotiation"]


def test_empty_values_sort_last(client, data):
    assert names(client, "/api/deals?sort=contact&dir=desc")[-1] == "Loyalty app"


def test_fifty_rows_a_page_with_totals(client, make):
    org = make.org("Big")
    for i in range(120):
        make.contact(org, f"Person {i:03d}")
    first = client.get("/api/contacts?sort=name").json()
    assert first["total"] == 120 and len(first["items"]) == 50 and first["page_size"] == 50
    assert first["items"][0]["name"] == "Person 000"
    third = client.get("/api/contacts?sort=name&page=3").json()
    assert len(third["items"]) == 20 and third["items"][0]["name"] == "Person 100"
    assert client.get("/api/contacts?page=4").json()["items"] == []
    searched = client.get("/api/contacts?q=person 01&page_size=5").json()
    assert searched["total"] == 10 and len(searched["items"]) == 5


def test_sort_and_search_and_filter_together(client, data):
    rows = client.get("/api/deals?q=bluebird&sort=value&dir=desc&stage=negotiation").json()
    assert [r["name"] for r in rows["items"]] == ["Loyalty app"] and rows["total"] == 1


def test_unknown_sort_falls_back_to_the_default(client, data):
    assert names(client, "/api/organizations?sort=nonsense") == ["Acme Robotics", "Bluebird Foods"]


def test_bad_direction_is_refused(client):
    assert client.get("/api/organizations?dir=sideways").status_code == 422
