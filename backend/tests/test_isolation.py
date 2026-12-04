"""Tests never use the real database (R-DATA-01)."""

from accountable import config


def test_test_runs_never_point_at_the_real_database(client):
    assert config.db_path() != config.DEFAULT_DB
    from pathlib import Path

    in_use = Path(client.app.state.engine.url.database).resolve()
    assert in_use != config.DEFAULT_DB.resolve()


def test_database_path_can_be_set_by_environment(monkeypatch, tmp_path):
    monkeypatch.setenv("ACCOUNTABLE_DB", "backend/data/other.db")
    assert config.db_path() == config.ROOT / "backend" / "data" / "other.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(tmp_path / "x.db"))
    assert config.db_path() == tmp_path / "x.db"
    monkeypatch.delenv("ACCOUNTABLE_DB")
    assert config.db_path() == config.DEFAULT_DB


def test_e2e_tests_use_their_own_database():
    playwright = (config.ROOT / "playwright.config.ts").read_text(encoding="utf-8")
    assert "ACCOUNTABLE_DB" in playwright
    assert "accountable.db" not in playwright
