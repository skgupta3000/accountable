"""Shared fixtures. Every test gets its own temporary database and a fixed "today"."""

import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path

# Before the app is imported: never let a test reach the real database (R-DATA-01).
os.environ["ACCOUNTABLE_DB"] = str(Path(tempfile.gettempdir()) / "accountable-pytest-guard.db")
os.environ.pop("ACCOUNTABLE_TEST_MODE", None)

import pytest
from fastapi.testclient import TestClient

from accountable import config, seed
from accountable.db import make_engine, metadata
from accountable.main import create_app

# Wednesday 2 December 2026, 10:00 in New York.
FIXED_NOW = datetime(2026, 12, 2, 15, 0, tzinfo=timezone.utc)
TIME_ZONE = "America/New_York"


@pytest.fixture(autouse=True)
def fixed_clock(monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TZ", TIME_ZONE)
    config.set_now(FIXED_NOW)
    yield
    config.set_now(None)


@pytest.fixture
def db_file(tmp_path) -> Path:
    return tmp_path / "test.db"


@pytest.fixture
def engine(db_file):
    engine = make_engine(db_file)
    metadata.create_all(engine)
    yield engine
    engine.dispose()


def _client_for(engine, db_file):
    app = create_app(db_file, test_mode=False)
    app.state.engine = engine
    return TestClient(app)


@pytest.fixture
def client(engine, db_file):
    """API client on an empty database."""
    with _client_for(engine, db_file) as c:
        yield c


@pytest.fixture
def seeded(engine):
    """The engine, filled with the demo sample data."""
    with engine.begin() as conn:
        seed.build(conn)
    return engine


@pytest.fixture
def seeded_client(seeded, db_file):
    with _client_for(seeded, db_file) as c:
        yield c


@pytest.fixture(scope="session")
def full_client(tmp_path_factory):
    """API client on the full-size data set: 5,000 contacts and 2,000 deals (R-TEST-04)."""
    config.set_now(FIXED_NOW)
    os.environ["ACCOUNTABLE_TZ"] = TIME_ZONE
    path = tmp_path_factory.mktemp("full") / "full.db"
    engine = make_engine(path)
    seed.reset(engine, "full")
    with _client_for(engine, path) as c:
        yield c
    engine.dispose()


class Make:
    """Creates records through the API, with sensible defaults, for small known data sets."""

    def __init__(self, client: TestClient):
        self.client = client

    def _post(self, path: str, body: dict) -> dict:
        response = self.client.post(path, json=body)
        assert response.status_code == 201, response.text
        return response.json()

    def org(self, name="Acme Ltd", **extra) -> dict:
        return self._post("/api/organizations", {"name": name, **extra})

    def contact(self, org: dict, name="Jane Doe", **extra) -> dict:
        return self._post("/api/contacts", {"name": name, "organization_id": org["id"], **extra})

    def deal(self, org: dict, name="Big deal", value=1_000_000, contact: dict | None = None, **extra) -> dict:
        body = {"name": name, "organization_id": org["id"], "value": value, **extra}
        if contact:
            body["contact_id"] = contact["id"]
        return self._post("/api/deals", body)

    def activity(self, description="A note", type="note", contact=None, deal=None, **extra) -> dict:
        body = {"type": type, "description": description, **extra}
        if contact:
            body["contact_id"] = contact["id"]
        if deal:
            body["deal_id"] = deal["id"]
        return self._post("/api/activities", body)


@pytest.fixture
def make(client) -> Make:
    return Make(client)
