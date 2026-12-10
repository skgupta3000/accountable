"""The repo is set up as the spec says (R-CMD-01 to R-CMD-04, R-UI-01, R-UI-03, C2, C3)."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def load(path: str) -> dict:
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def test_root_package_has_scripts_and_workspace():
    pkg = load("package.json")
    assert pkg["workspaces"] == ["frontend"]
    for script in ("dev", "test", "seed", "check", "check:quick", "format"):
        assert script in pkg["scripts"], script
    assert "concurrently" in pkg["scripts"]["dev"]
    assert "uvicorn" in pkg["scripts"]["dev"]
    assert "accountable.seed" in pkg["scripts"]["seed"]
    assert "--quick" in pkg["scripts"]["check:quick"]
    assert "@playwright/test" in pkg["devDependencies"]


def test_npm_test_runs_all_three_suites_in_order():
    steps = (ROOT / "scripts" / "steps.mjs").read_text(encoding="utf-8")
    positions = [steps.index(s) for s in ("pytest", "--workspace frontend", "playwright test")]
    assert positions == sorted(positions)


def test_layout_is_grouped_by_business_area():
    backend = ROOT / "backend" / "accountable"
    for name in ("main.py", "config.py", "db.py", "seed.py"):
        assert (backend / name).is_file(), name
    crm = backend / "crm"
    for name in (
        "__init__.py",
        "tables.py",
        "stages.py",
        "organizations.py",
        "contacts.py",
        "deals.py",
        "activities.py",
        "pipeline.py",
        "dashboard.py",
    ):
        assert (crm / name).is_file(), name
    src = ROOT / "frontend" / "src"
    for folder in ("styles", "lib", "ui"):
        assert (src / folder).is_dir(), folder
    for feature in ("organizations", "contacts", "deals", "activities", "pipeline", "dashboard"):
        assert (src / "features" / feature).is_dir(), feature
    assert (ROOT / "e2e").is_dir()


def test_frontend_uses_vite_react_and_proxies_api():
    pkg = load("frontend/package.json")
    deps = pkg["dependencies"] | pkg["devDependencies"]
    for name in ("react", "react-dom", "vite", "typescript", "vitest"):
        assert name in deps, name
    vite = (ROOT / "frontend" / "vite.config.ts").read_text(encoding="utf-8")
    assert '"/api"' in vite


def test_frontend_has_the_chosen_libraries_and_bundled_fonts():
    deps = load("frontend/package.json")["dependencies"]
    for name in (
        "react-router",
        "@tanstack/react-query",
        "@tanstack/react-table",
        "@dnd-kit/core",
        "@dnd-kit/sortable",
        "recharts",
        "react-hook-form",
        "zod",
        "@radix-ui/react-dialog",
        "@radix-ui/react-dropdown-menu",
        "date-fns",
        "lucide-react",
        "@fontsource/instrument-sans",
        "@fontsource/instrument-serif",
        "@fontsource/jetbrains-mono",
    ):
        assert name in deps, name


def test_status_lists_prerequisites_and_the_run_command():
    status = (ROOT / "docs" / "STATUS.md").read_text(encoding="utf-8")
    section = status.split("## How to run", 1)[1]
    for needed in ("Node", "uv", "Chrome", "npm install", "npm run dev", "npm run seed", "npm test"):
        assert needed in section, needed
