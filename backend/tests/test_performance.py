"""Speed with the full-size data: 5,000 contacts and 2,000 deals (R-TEST-04, R-API-02, C9)."""

import time

import pytest

LIMIT_MS = 300


def timed(client, path) -> float:
    client.get(path)  # warm up
    best = float("inf")
    for _ in range(3):
        start = time.perf_counter()
        response = client.get(path)
        best = min(best, (time.perf_counter() - start) * 1000)
        assert response.status_code == 200
    return best


def test_full_size_data_is_there(full_client):
    assert full_client.get("/api/contacts").json()["total"] == 5000
    assert full_client.get("/api/deals").json()["total"] == 2000


@pytest.mark.parametrize(
    "path",
    [
        "/api/contacts",
        "/api/contacts?q=patel",
        "/api/contacts?q=logistics&sort=organization&dir=desc",
        "/api/contacts?status=customer&sort=email",
        "/api/contacts?sort=name&page=60",
        "/api/deals",
        "/api/deals?q=scanners",
        "/api/deals?q=nguyen&sort=contact",
        "/api/deals?sort=expected&dir=desc",
        "/api/deals?late=true&sort=close_date",
        "/api/organizations",
        "/api/organizations?sort=contacts&dir=desc",
        "/api/organizations?q=health&sort=deals",
        "/api/activities?q=pricing",
        "/api/contacts/options?prefer_organization_id=5",
    ],
)
def test_list_search_and_sort_under_300_ms(full_client, path):
    assert timed(full_client, path) < LIMIT_MS


def test_pipeline_under_300_ms(full_client):
    board = full_client.get("/api/pipeline").json()
    assert sum(c["count"] for c in board["columns"]) > 1000
    assert timed(full_client, "/api/pipeline") < LIMIT_MS


def test_dashboard_under_300_ms(full_client):
    assert timed(full_client, "/api/dashboard") < LIMIT_MS
