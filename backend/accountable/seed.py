"""Sample data. `python -m accountable.seed` (or `npm run seed`) deletes and rebuilds the database.

The data comes from a fixed random seed, so it's the same every time, and every
date is relative to today, so it always looks current (R-SEED-01). The names
and wording are kept at the top of the file.

`build(conn, size="full")` makes the full-size set (5,000 contacts, 2,000
deals) used by the speed checks. Only the tests use it (Concern 12).
"""

import random
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path

from sqlalchemy import Connection, Engine, insert

from . import config
from .crm.stages import CLOSED_STAGES, LABELS, OPEN_STAGES, USUAL_PROBABILITY
from .crm.tables import activities, contacts, deals, organizations
from .db import make_engine, metadata

RANDOM_SEED = 20261202

# ---------------------------------------------------------------- wording

ORGANIZATIONS = [
    ("Northwind Logistics", "Logistics"), ("Atlas Freight", "Logistics"), ("Bluewater Shipping", "Logistics"),
    ("Cobalt Manufacturing", "Manufacturing"), ("Quarry Tools", "Manufacturing"), ("Ironbridge Fabrication", "Manufacturing"),
    ("Keel & Rivet Works", "Manufacturing"), ("Brightline Health", "Healthcare"), ("Solace Clinics", "Healthcare"),
    ("Meadowbank Medical", "Healthcare"), ("Harbor Retail Group", "Retail"), ("Verde Foods", "Retail"),
    ("Juniper Home Stores", "Retail"), ("Pinecrest Bank", "Finance"), ("Keystone Insurance", "Finance"),
    ("Granite Credit Union", "Finance"), ("Meridian Schools", "Education"), ("Lakeshore College", "Education"),
    ("Oakfield Academy Trust", "Education"), ("Lumen Software", "Software"), ("Orbit Analytics", "Software"),
    ("Tidewater Energy", "Energy"), ("Sunfield Power", "Energy"), ("Fernwood Hotels", "Hospitality"),
    ("Copperleaf Resorts", "Hospitality"), ("Redwood Construction", "Construction"), ("Summit Builders", "Construction"),
    ("Clearpath Legal", "Professional services"), ("Hartwell Accountants", "Professional services"),
    ("Silverline Telecom", "Telecoms"), ("Beacon Media", "Media"), ("Foxglove Studios", "Media"),
    ("Evergreen Farms", "Agriculture"), ("Riverside Council", "Public sector"), ("Westbrook Transit", "Public sector"),
    ("Nimbus Cloud Services", "Software"), ("Saltmarsh Breweries", "Food and drink"), ("Highgate Dental", "Healthcare"),
    ("Marlow Property", "Real estate"), ("Kestrel Aviation", "Logistics"),
]

ORGANIZATION_NOTES = [
    "Prefers quarterly reviews in person.", "Budget year starts in April.", "Procurement team signs off anything over $50,000.",
    "Long-standing customer, referred two others.", "Moving to a new head office next year.", None, None, None,
]

FIRST_NAMES = [
    "Amira", "James", "Grace", "Alex", "Ruth", "Tom", "Priya", "Daniel", "Sofia", "Marcus", "Hannah", "Kenji",
    "Olivia", "Mateo", "Chloe", "Samuel", "Leila", "Ethan", "Nadia", "Lucas", "Zara", "Oliver", "Isla", "Noah",
    "Maya", "Felix", "Aisha", "Ben", "Clara", "Diego", "Elena", "Finn", "Hana", "Ivan", "Julia", "Kofi",
    "Lena", "Mohammed", "Nina", "Owen", "Paula", "Rafael", "Sara", "Theo", "Uma", "Victor", "Wendy", "Yusuf",
]
LAST_NAMES = [
    "Malik", "Wu", "Sato", "Lindqvist", "Clarke", "Nguyen", "Patel", "Okafor", "Rossi", "Brennan", "Fischer",
    "Tanaka", "Hughes", "Alvarez", "Dubois", "Kowalski", "Haddad", "Murphy", "Novak", "Silva", "Khan", "Bennett",
    "Larsen", "Moreau", "Osei", "Price", "Quinn", "Reyes", "Schmidt", "Turner", "Varga", "Walsh", "Young",
    "Zhang", "Abbott", "Byrne", "Costa", "Doyle", "Ellis", "Ferreira", "Gallagher", "Hale",
]
JOB_TITLES = [
    "Operations Director", "Head of IT", "Finance Manager", "Procurement Lead", "Chief Executive", "Office Manager",
    "Sales Director", "Project Manager", "Head of Operations", "IT Manager", "Chief Financial Officer",
    "Facilities Manager", "Product Manager", "Purchasing Manager", "Managing Director", None,
]

DEAL_NAMES = [
    "Warehouse scanners", "Fleet tracking rollout", "Branch kiosks", "Menu analytics", "Clinic scheduling pilot",
    "Plant sensors phase 1", "Annual support renewal", "Student portal", "Claims dashboard", "Guest wifi upgrade",
    "Store POS refresh", "Grid monitoring", "Data warehouse", "Patient intake forms", "Route optimisation",
    "Enterprise licence", "Core banking add-on", "Telehealth bundle", "Tooling ERP link", "Supplier portal",
    "Hotel booking engine", "Fleet maintenance app", "Fraud alerts", "Campus wifi", "Payroll module",
    "Kiosk maintenance", "Energy audit tool", "Inventory sync", "Customer loyalty app", "Document archive",
    "Security review", "Training programme", "Onboarding portal", "Field service app", "Reporting suite",
    "Cloud migration", "Contract renewal", "Help desk upgrade", "Asset tracking", "Booking system",
    "Mobile ordering", "Quality checks app", "Shift planner", "Expense tracking", "Website rebuild",
]

NOTE_TEXTS = [
    "Budget approved for next quarter, waiting on legal", "Asked for references from a similar customer",
    "New finance lead starts next month", "Prefers email over calls", "Comparing us with two other suppliers",
    "Wants a phased rollout across sites", "Decision pushed back until after the board meeting",
    "Interested in the annual plan", "Raised concerns about the setup timeline",
]
CALL_TEXTS = [
    "Intro call with {first}", "Call with {first} about rollout dates", "Pricing call with {first}",
    "Checked in with {first} on next steps", "Call with {first} about contract terms", "Demo follow-up call with {first}",
    "Call with {first} about support hours",
]
EMAIL_TEXTS = [
    "Sent proposal and pricing sheet", "Sent case study to {first}", "Emailed {first} the draft contract",
    "Sent meeting notes to {first}", "Replied to {first} about integration questions", "Sent revised quote to {first}",
]
FOLLOW_UP_TEXTS = [
    "Send revised pricing", "Chase signed order form", "Book demo with IT team", "Call about contract terms",
    "Share case study", "Confirm start date", "Send renewal reminder", "Check on budget sign-off",
    "Arrange site visit", "Follow up on security questions",
]

# Demo size (Concern 12) and full size (R-TEST-04).
SIZES = {
    "demo": {"organizations": 40, "contacts": 200, "deals": 120, "other_activities": 170},
    "full": {"organizations": 400, "contacts": 5000, "deals": 2000, "other_activities": 2000},
}

# Share of deals at each stage.
STAGE_MIX = {"new": 0.20, "qualified": 0.17, "proposal": 0.13, "negotiation": 0.10, "won": 0.27, "lost": 0.13}


# ---------------------------------------------------------------- helpers


@dataclass
class Built:
    organizations: int
    contacts: int
    deals: int
    activities: int


def _at(day: date, rng: random.Random, start_hour: int = 8, end_hour: int = 18) -> datetime:
    """A time during the working day on local `day`, as UTC."""
    local = datetime.combine(day, time(rng.randint(start_hour, end_hour - 1), rng.choice((0, 10, 15, 20, 30, 40, 45, 50))))
    return local.replace(tzinfo=config.local_tz()).astimezone(timezone.utc)


def _clamp(moment: datetime, latest: datetime) -> datetime:
    return min(moment, latest)


def _money(rng: random.Random) -> int:
    """A believable deal value in cents."""
    dollars = rng.choice((4, 6, 8, 9, 12, 14, 18, 22, 24, 27, 31, 36, 38, 42, 47, 54, 56, 64, 71, 88, 95, 120, 140))
    return (dollars * 1000 + rng.choice((0, 0, 0, 500, 200, 400))) * 100


def _stage_counts(total: int) -> dict[str, int]:
    counts = {stage: int(total * share) for stage, share in STAGE_MIX.items()}
    counts["new"] += total - sum(counts.values())
    return counts


def _website(name: str) -> str:
    slug = "".join(ch for ch in name.lower().replace("&", "and") if ch.isalnum())
    return f"https://www.{slug}.com"


# ---------------------------------------------------------------- build


def build(conn: Connection, size: str = "demo") -> Built:
    """Fill an empty database with sample data."""
    rng = random.Random(RANDOM_SEED)
    sizes = SIZES[size]
    today = config.today()
    now = config.now()

    # Organizations
    org_rows = []
    for i in range(sizes["organizations"]):
        name, industry = ORGANIZATIONS[i % len(ORGANIZATIONS)]
        if i >= len(ORGANIZATIONS):
            name = f"{name} {i // len(ORGANIZATIONS) + 1}"
        created = _at(today - timedelta(days=rng.randint(200, 700)), rng)
        org_rows.append({
            "id": i + 1, "name": name, "industry": industry, "website": _website(name),
            "notes": rng.choice(ORGANIZATION_NOTES), "created_at": created, "updated_at": created,
        })
    conn.execute(insert(organizations), org_rows)

    # Contacts: every organization gets at least one, the rest are spread at random.
    contact_rows = []
    by_org: dict[int, list[int]] = {o["id"]: [] for o in org_rows}
    used_names: set[str] = set()
    statuses = ["lead"] * 45 + ["qualified"] * 30 + ["customer"] * 25
    for i in range(sizes["contacts"]):
        org = org_rows[i] if i < len(org_rows) else rng.choice(org_rows)
        while True:
            first, last = rng.choice(FIRST_NAMES), rng.choice(LAST_NAMES)
            name = f"{first} {last}"
            if name not in used_names or len(used_names) >= len(FIRST_NAMES) * len(LAST_NAMES):
                break
        if name in used_names:
            name = f"{name} {i}"
        used_names.add(name)
        domain = org["website"].removeprefix("https://www.")
        created = _at(today - timedelta(days=rng.randint(30, 400)), rng)
        contact_rows.append({
            "id": i + 1, "name": name, "organization_id": org["id"],
            "email": f"{first.lower()}.{last.lower()}@{domain}" if rng.random() > 0.05 else None,
            "phone": f"+1 ({rng.randint(201, 989)}) 555-01{rng.randint(0, 99):02d}" if rng.random() > 0.15 else None,
            "job_title": rng.choice(JOB_TITLES), "status": rng.choice(statuses),
            "created_at": created, "updated_at": created,
        })
        by_org[org["id"]].append(i + 1)
    conn.execute(insert(contacts), contact_rows)
    contact_by_id = {c["id"]: c for c in contact_rows}

    # Deals, with the stage history that got each one where it is.
    counts = _stage_counts(sizes["deals"])
    deal_rows: list[dict] = []
    activity_rows: list[dict] = []
    stage_plan = [stage for stage, n in counts.items() for _ in range(n)]
    late_left = max(5, sizes["deals"] // 20)
    closed_index = {"won": 0, "lost": 0}
    positions: dict[str, int] = {s: 0 for s in counts}

    names = DEAL_NAMES[:]
    rng.shuffle(names)
    for i, stage in enumerate(stage_plan):
        deal_id = i + 1
        org = rng.choice(org_rows)
        people = by_org[org["id"]]
        contact_id = rng.choice(people) if people and rng.random() > 0.08 else None
        value = _money(rng)

        if stage in CLOSED_STAGES:
            # Spread over the last 12 months; the first few of each fall in the last 30 days.
            n = closed_index[stage]
            closed_index[stage] += 1
            recent = 6 if stage == "won" else 3
            if size == "full":
                recent *= 8
            if n == 0:
                close = today - timedelta(days=rng.randint(0, today.day - 1))  # so this month has one
            elif n < recent:
                close = today - timedelta(days=rng.randint(0, 28))
            else:
                # One month after another, going back up to 11 months, so every month has some.
                month = config.add_months(today, -(1 + (n - recent) % 11))
                close = min(month + timedelta(days=rng.randint(0, 27)), today - timedelta(days=30))
            reached = rng.choice(("proposal", "negotiation", "negotiation")) if stage == "won" else rng.choice(OPEN_STAGES)
            created_day = close - timedelta(days=rng.randint(20, 120))
        else:
            reached = stage
            if late_left > 0 and rng.random() < 0.15:
                late_left -= 1
                close = today - timedelta(days=rng.randint(1, 20))
            else:
                close = today + timedelta(days=rng.randint(5, 160))
            created_day = today - timedelta(days=rng.randint(5 + 8 * OPEN_STAGES.index(stage), 200))
            if created_day > close:
                created_day = close - timedelta(days=rng.randint(10, 60))
        created_day = min(created_day, today)
        created = _at(created_day, rng)

        # The stages it moved through: New, then each open stage up to the furthest, then Won or Lost.
        path = list(OPEN_STAGES[: OPEN_STAGES.index(reached) + 1])
        if stage in CLOSED_STAGES:
            path.append(stage)
        moves = list(zip(path, path[1:]))
        end = _at(close, rng) if stage in CLOSED_STAGES else now - timedelta(hours=rng.randint(2, 72))
        end = max(end, created + timedelta(hours=len(moves) + 1))
        span = (end - created) / (len(moves) + 1)
        last_moved = created
        for step, (frm, to) in enumerate(moves, start=1):
            moved = created + span * step if to not in CLOSED_STAGES else end
            moved = _clamp(moved, now - timedelta(minutes=5))
            last_moved = moved
            activity_rows.append({
                "type": "stage_change", "deal_id": deal_id, "contact_id": contact_id,
                "description": f"Moved from {LABELS[frm]} to {LABELS[to]}", "from_stage": frm, "to_stage": to,
                "occurred_at": moved, "follow_up_done": False, "created_at": moved, "updated_at": moved,
            })

        probability = USUAL_PROBABILITY[stage]
        if stage in OPEN_STAGES and rng.random() < 0.12:
            probability = max(5, min(95, probability + rng.choice((-15, -10, 10, 15))))

        positions[stage] += 1
        deal_rows.append({
            "id": deal_id, "name": names[i % len(names)], "organization_id": org["id"], "contact_id": contact_id,
            "stage": stage, "furthest_stage": reached, "value": value, "probability": probability,
            "close_date": close, "position": float(positions[stage]),
            "created_at": created, "updated_at": last_moved,
        })

    # Order each column: open stages by close date, Won and Lost newest first.
    for stage in counts:
        column = [d for d in deal_rows if d["stage"] == stage]
        column.sort(key=lambda d: d["close_date"], reverse=stage in CLOSED_STAGES)
        for pos, d in enumerate(column, start=1):
            d["position"] = float(pos)
    conn.execute(insert(deals), deal_rows)

    # Notes, calls and emails, on contacts, deals or both.
    with_contact = [d for d in deal_rows if d["contact_id"]]
    follow_ups_overdue = max(4, sizes["other_activities"] // 30)
    follow_ups_soon = max(8, sizes["other_activities"] // 20)
    for n in range(sizes["other_activities"]):
        kind = rng.choice(("note", "call", "call", "email", "email"))
        roll = rng.random()
        if roll < 0.55 and with_contact:
            deal = rng.choice(with_contact)
            deal_id, contact_id = deal["id"], deal["contact_id"]
        elif roll < 0.7:
            deal = rng.choice(deal_rows)
            deal_id, contact_id = deal["id"], None
        else:
            deal_id, contact_id = None, rng.choice(contact_rows)["id"]
        first = contact_by_id[contact_id]["name"].split()[0] if contact_id else "the team"
        texts = {"note": NOTE_TEXTS, "call": CALL_TEXTS, "email": EMAIL_TEXTS}[kind]
        description = rng.choice(texts).format(first=first)

        occurred = _clamp(_at(today - timedelta(days=rng.randint(0, 120)), rng), now - timedelta(minutes=10))
        follow_up, done = None, False
        if n < follow_ups_overdue:
            follow_up = today - timedelta(days=rng.randint(1, 10))
            occurred = _clamp(_at(follow_up - timedelta(days=rng.randint(3, 14)), rng), now)
            description = rng.choice(FOLLOW_UP_TEXTS)
        elif n < follow_ups_overdue + follow_ups_soon:
            follow_up = today + timedelta(days=rng.randint(0, 13))
            occurred = _clamp(_at(today - timedelta(days=rng.randint(0, 10)), rng), now - timedelta(minutes=10))
            description = rng.choice(FOLLOW_UP_TEXTS)
        elif rng.random() < 0.12:
            follow_up = occurred.date() + timedelta(days=rng.randint(3, 40))
            done = follow_up < today or rng.random() < 0.3
        activity_rows.append({
            "type": kind, "deal_id": deal_id, "contact_id": contact_id, "description": description,
            "occurred_at": occurred, "follow_up_date": follow_up, "follow_up_done": done,
            "from_stage": None, "to_stage": None, "created_at": occurred, "updated_at": occurred,
        })

    for row in activity_rows:
        row.setdefault("follow_up_date", None)
    activity_rows.sort(key=lambda a: a["occurred_at"])
    for i, row in enumerate(activity_rows, start=1):
        row["id"] = i
    conn.execute(insert(activities), activity_rows)
    return Built(len(org_rows), len(contact_rows), len(deal_rows), len(activity_rows))


def reset(engine: Engine, size: str = "demo") -> Built:
    """Drop every table, create them again and fill them with sample data."""
    metadata.drop_all(engine)
    metadata.create_all(engine)
    with engine.begin() as conn:
        return build(conn, size)


def reset_file(path: Path | None = None) -> Built:
    engine = make_engine(path or config.db_path())
    try:
        return reset(engine)
    finally:
        engine.dispose()


if __name__ == "__main__":
    built = reset_file()
    print(
        f"Database reset to the sample data: {built.organizations} organizations, {built.contacts} contacts, "
        f"{built.deals} deals and {built.activities} activities ({config.db_path()})."
    )
