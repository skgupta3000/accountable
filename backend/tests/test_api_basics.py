"""Routes, money, errors and status codes (R-API-01, R-API-06, R-API-18)."""

from fastapi import FastAPI

from accountable.crm import router as crm_router
from accountable.main import create_app


def paths(app: FastAPI) -> set[str]:
    return set(app.openapi()["paths"])


def test_every_route_is_under_api():
    found = paths(create_app(test_mode=False))
    assert found
    assert all(p.startswith("/api/") for p in found), found


def test_every_crm_route_comes_through_the_one_crm_router():
    crm_only = FastAPI()
    crm_only.include_router(crm_router)
    crm_paths = paths(crm_only)
    expected = {
        "/organizations",
        "/contacts",
        "/deals",
        "/activities",
        "/pipeline",
        "/dashboard",
        "/deals/{deal_id}/move",
        "/contacts/options",
    }
    assert expected <= crm_paths
    app_paths = paths(create_app(test_mode=False))
    assert {"/api" + p for p in crm_paths} <= app_paths
    # Nothing CRM-related is mounted any other way.
    assert app_paths - {"/api" + p for p in crm_paths} == {"/api/hello"}


def test_test_reset_route_only_in_test_mode():
    assert "/api/test/reset" not in paths(create_app(test_mode=False))
    assert "/api/test/reset" in paths(create_app(test_mode=True))


def test_money_is_integer_cents_in_and_out(client, make):
    org = make.org()
    deal = client.post("/api/deals", json={"name": "D", "organization_id": org["id"], "value": 1_250_050}).json()
    assert deal["value"] == 1_250_050 and isinstance(deal["value"], int)
    assert deal["expected"] == 125_005  # 10% of $12,500.50, in cents
    response = client.post("/api/deals", json={"name": "D", "organization_id": org["id"], "value": 12.5})
    assert response.status_code == 422
    assert response.json()["detail"] == "Value must be a whole number."


def test_validation_errors_are_plain_sentences(client, make):
    org = make.org()
    cases = [
        ("/api/organizations", {}, "Name is required."),
        ("/api/organizations", {"name": "   "}, "Name is required."),
        ("/api/contacts", {"name": "Jane"}, "Organization is required."),
        (
            "/api/contacts",
            {"name": "Jane", "organization_id": org["id"], "email": "jane"},
            "Enter a valid email address, like name@company.com.",
        ),
        ("/api/deals", {"name": "D", "organization_id": org["id"]}, "Value is required."),
        ("/api/deals", {"name": "D", "organization_id": org["id"], "value": -5}, "Value can't be negative."),
        (
            "/api/deals",
            {"name": "D", "organization_id": org["id"], "value": 5, "probability": 120},
            "Probability must be between 0 and 100.",
        ),
        (
            "/api/deals",
            {"name": "D", "organization_id": org["id"], "value": 5, "stage": "maybe"},
            "Stage isn't one of the allowed values.",
        ),
        ("/api/activities", {"type": "note"}, "Description is required."),
    ]
    for path, body, message in cases:
        response = client.post(path, json=body)
        assert response.status_code == 422, (path, body, response.text)
        assert response.json() == {"detail": message}


def test_refusals_have_a_plain_detail(client, make):
    org = make.org()
    make.contact(org)
    response = client.delete(f"/api/organizations/{org['id']}")
    assert response.status_code == 409
    assert isinstance(response.json()["detail"], str)
    response = client.get("/api/deals/999")
    assert response.status_code == 404
    assert response.json()["detail"] == "That deal doesn't exist. It may have been deleted."
    response = client.post("/api/contacts", json={"name": "Jane", "organization_id": 999})
    assert response.status_code == 400
    assert response.json()["detail"] == "That organization doesn't exist. It may have been deleted."


def test_status_codes_for_create_update_delete(client):
    for path, body in [
        ("/api/organizations", {"name": "Acme"}),
    ]:
        created = client.post(path, json=body)
        assert created.status_code == 201
        record = created.json()
        assert client.patch(f"{path}/{record['id']}", json={"name": "Acme 2"}).status_code == 200
        assert client.delete(f"{path}/{record['id']}").status_code == 204
        assert client.get(f"{path}/{record['id']}").status_code == 404
        assert client.delete(f"{path}/{record['id']}").status_code == 404
