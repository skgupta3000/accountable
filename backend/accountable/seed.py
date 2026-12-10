"""Sample data. `python -m accountable.seed` (or `npm run seed`) deletes and rebuilds the database.

The data comes from a fixed random seed, so it's the same every time, and every
date is relative to today, so it always looks current (R-SEED-01). The names
and wording are kept at the top of the file.

`build(conn, size="full")` makes the full-size set (5,000 contacts, 2,000
deals) used by the speed checks. Only the tests use it (Concern 12).
"""

import random
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from itertools import pairwise
from pathlib import Path
from typing import Any

from sqlalchemy import Connection, Engine, insert

from . import config
from .crm.stages import CLOSED_STAGES, LABELS, OPEN_STAGES, USUAL_PROBABILITY
from .crm.tables import activities, contacts, deals, organizations
from .db import make_engine, metadata

RANDOM_SEED = 20261202

# ---------------------------------------------------------------- wording

ORGANIZATIONS = [
    ("Northwind Logistics", "Logistics"),
    ("Atlas Freight", "Logistics"),
    ("Bluewater Shipping", "Logistics"),
    ("Cobalt Manufacturing", "Manufacturing"),
    ("Quarry Tools", "Manufacturing"),
    ("Ironbridge Fabrication", "Manufacturing"),
    ("Keel & Rivet Works", "Manufacturing"),
    ("Brightline Health", "Healthcare"),
    ("Solace Clinics", "Healthcare"),
    ("Meadowbank Medical", "Healthcare"),
    ("Harbor Retail Group", "Retail"),
    ("Verde Foods", "Retail"),
    ("Juniper Home Stores", "Retail"),
    ("Pinecrest Bank", "Finance"),
    ("Keystone Insurance", "Finance"),
    ("Granite Credit Union", "Finance"),
    ("Meridian Schools", "Education"),
    ("Lakeshore College", "Education"),
    ("Oakfield Academy Trust", "Education"),
    ("Lumen Software", "Software"),
    ("Orbit Analytics", "Software"),
    ("Tidewater Energy", "Energy"),
    ("Sunfield Power", "Energy"),
    ("Fernwood Hotels", "Hospitality"),
    ("Copperleaf Resorts", "Hospitality"),
    ("Redwood Construction", "Construction"),
    ("Summit Builders", "Construction"),
    ("Clearpath Legal", "Professional services"),
    ("Hartwell Accountants", "Professional services"),
    ("Silverline Telecom", "Telecoms"),
    ("Beacon Media", "Media"),
    ("Foxglove Studios", "Media"),
    ("Evergreen Farms", "Agriculture"),
    ("Riverside Council", "Public sector"),
    ("Westbrook Transit", "Public sector"),
    ("Nimbus Cloud Services", "Software"),
    ("Saltmarsh Breweries", "Food and drink"),
    ("Highgate Dental", "Healthcare"),
    ("Marlow Property", "Real estate"),
    ("Kestrel Aviation", "Logistics"),
]

ORGANIZATION_NOTES = [
    "Prefers quarterly reviews in person.",
    "Budget year starts in April.",
    "Procurement team signs off anything over $50,000.",
    "Long-standing customer, referred two others.",
    "Moving to a new head office next year.",
    None,
    None,
    None,
]

FIRST_NAMES = [
    "Amira",
    "James",
    "Grace",
    "Alex",
    "Ruth",
    "Tom",
    "Priya",
    "Daniel",
    "Sofia",
    "Marcus",
    "Hannah",
    "Kenji",
    "Olivia",
    "Mateo",
    "Chloe",
    "Samuel",
    "Leila",
    "Ethan",
    "Nadia",
    "Lucas",
    "Zara",
    "Oliver",
    "Isla",
    "Noah",
    "Maya",
    "Felix",
    "Aisha",
    "Ben",
    "Clara",
    "Diego",
    "Elena",
    "Finn",
    "Hana",
    "Ivan",
    "Julia",
    "Kofi",
    "Lena",
    "Mohammed",
    "Nina",
    "Owen",
    "Paula",
    "Rafael",
    "Sara",
    "Theo",
    "Uma",
    "Victor",
    "Wendy",
    "Yusuf",
]
LAST_NAMES = [
    "Malik",
    "Wu",
    "Sato",
    "Lindqvist",
    "Clarke",
    "Nguyen",
    "Patel",
    "Okafor",
    "Rossi",
    "Brennan",
    "Fischer",
    "Tanaka",
    "Hughes",
    "Alvarez",
    "Dubois",
    "Kowalski",
    "Haddad",
    "Murphy",
    "Novak",
    "Silva",
    "Khan",
    "Bennett",
    "Larsen",
    "Moreau",
    "Osei",
    "Price",
    "Quinn",
    "Reyes",
    "Schmidt",
    "Turner",
    "Varga",
    "Walsh",
    "Young",
    "Zhang",
    "Abbott",
    "Byrne",
    "Costa",
    "Doyle",
    "Ellis",
    "Ferreira",
    "Gallagher",
    "Hale",
]
JOB_TITLES = [
    "Operations Director",
    "Head of IT",
    "Finance Manager",
    "Procurement Lead",
    "Chief Executive",
    "Office Manager",
    "Sales Director",
    "Project Manager",
    "Head of Operations",
    "IT Manager",
    "Chief Financial Officer",
    "Facilities Manager",
    "Product Manager",
    "Purchasing Manager",
    "Managing Director",
    None,
]

DEAL_NAMES = [
    "Warehouse scanners",
    "Fleet tracking rollout",
    "Branch kiosks",
    "Menu analytics",
    "Clinic scheduling pilot",
    "Plant sensors phase 1",
    "Annual support renewal",
    "Student portal",
    "Claims dashboard",
    "Guest wifi upgrade",
    "Store POS refresh",
    "Grid monitoring",
    "Data warehouse",
    "Patient intake forms",
    "Route optimisation",
    "Enterprise licence",
    "Core banking add-on",
    "Telehealth bundle",
    "Tooling ERP link",
    "Supplier portal",
    "Hotel booking engine",
    "Fleet maintenance app",
    "Fraud alerts",
    "Campus wifi",
    "Payroll module",
    "Kiosk maintenance",
    "Energy audit tool",
    "Inventory sync",
    "Customer loyalty app",
    "Document archive",
    "Security review",
    "Training programme",
    "Onboarding portal",
    "Field service app",
    "Reporting suite",
    "Cloud migration",
    "Contract renewal",
    "Help desk upgrade",
    "Asset tracking",
    "Booking system",
    "Mobile ordering",
    "Quality checks app",
    "Shift planner",
    "Expense tracking",
    "Website rebuild",
]

NOTE_TEXTS = [
    "Budget approved for next quarter, waiting on legal",
    "Asked for references from a similar customer",
    "New finance lead starts next month",
    "Prefers email over calls",
    "Comparing us with two other suppliers",
    "Wants a phased rollout across sites",
    "Decision pushed back until after the board meeting",
    "Interested in the annual plan",
    "Raised concerns about the setup timeline",
]
CALL_TEXTS = [
    "Intro call with {first}",
    "Call with {first} about rollout dates",
    "Pricing call with {first}",
    "Checked in with {first} on next steps",
    "Call with {first} about contract terms",
    "Demo follow-up call with {first}",
    "Call with {first} about support hours",
]
EMAIL_TEXTS = [
    "Sent proposal and pricing sheet",
    "Sent case study to {first}",
    "Emailed {first} the draft contract",
    "Sent meeting notes to {first}",
    "Replied to {first} about integration questions",
    "Sent revised quote to {first}",
]
FOLLOW_UP_TEXTS = [
    "Send revised pricing",
    "Chase signed order form",
    "Book demo with IT team",
    "Call about contract terms",
    "Share case study",
    "Confirm start date",
    "Send renewal reminder",
    "Check on budget sign-off",
    "Arrange site visit",
    "Follow up on security questions",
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
    local = datetime.combine(
        day, time(rng.randint(start_hour, end_hour - 1), rng.choice((0, 10, 15, 20, 30, 40, 45, 50)))
    )
    return local.replace(tzinfo=config.local_tz()).astimezone(UTC)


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

# A row about to be inserted, keyed by column name.
Row = dict[str, Any]


def build(conn: Connection, size: str = "demo") -> Built:
    """Fill an empty database with sample data.

    Each part draws from the same random sequence, in this order, so the data never changes.
    """
    rng = random.Random(RANDOM_SEED)
    sizes = SIZES[size]
    today = config.today()
    now = config.now()

    org_rows = _organization_rows(sizes["organizations"], today, rng)
    conn.execute(insert(organizations), org_rows)

    contact_rows = _contact_rows(sizes["contacts"], org_rows, today, rng)
    conn.execute(insert(contacts), contact_rows)

    deal_rows, stage_changes = _deal_rows(sizes["deals"], size, org_rows, contact_rows, today, now, rng)
    _order_columns(deal_rows)
    conn.execute(insert(deals), deal_rows)

    others = _other_activity_rows(sizes["other_activities"], deal_rows, contact_rows, today, now, rng)
    activity_rows = sorted(stage_changes + others, key=lambda a: a["occurred_at"])
    for i, row in enumerate(activity_rows, start=1):
        row["id"] = i
    conn.execute(insert(activities), activity_rows)
    return Built(len(org_rows), len(contact_rows), len(deal_rows), len(activity_rows))


def _organization_rows(count: int, today: date, rng: random.Random) -> list[Row]:
    rows = []
    for i in range(count):
        name, industry = ORGANIZATIONS[i % len(ORGANIZATIONS)]
        if i >= len(ORGANIZATIONS):
            name = f"{name} {i // len(ORGANIZATIONS) + 1}"
        created = _at(today - timedelta(days=rng.randint(200, 700)), rng)
        rows.append(
            {
                "id": i + 1,
                "name": name,
                "industry": industry,
                "website": _website(name),
                "notes": rng.choice(ORGANIZATION_NOTES),
                "created_at": created,
                "updated_at": created,
            }
        )
    return rows


def _contact_rows(count: int, org_rows: list[Row], today: date, rng: random.Random) -> list[Row]:
    """Every organization gets at least one contact, and the rest are spread at random."""
    rows = []
    used_names: set[str] = set()
    statuses = ["lead"] * 45 + ["qualified"] * 30 + ["customer"] * 25
    for i in range(count):
        org = org_rows[i] if i < len(org_rows) else rng.choice(org_rows)
        first, last, name = _unique_name(used_names, i, rng)
        domain = org["website"].removeprefix("https://www.")
        created = _at(today - timedelta(days=rng.randint(30, 400)), rng)
        rows.append(
            {
                "id": i + 1,
                "name": name,
                "organization_id": org["id"],
                "email": f"{first.lower()}.{last.lower()}@{domain}" if rng.random() > 0.05 else None,
                "phone": f"+1 ({rng.randint(201, 989)}) 555-01{rng.randint(0, 99):02d}"
                if rng.random() > 0.15
                else None,
                "job_title": rng.choice(JOB_TITLES),
                "status": rng.choice(statuses),
                "created_at": created,
                "updated_at": created,
            }
        )
    return rows


def _unique_name(used: set[str], i: int, rng: random.Random) -> tuple[str, str, str]:
    """A first name, last name and full name not used yet, numbered once every pairing is taken."""
    while True:
        first, last = rng.choice(FIRST_NAMES), rng.choice(LAST_NAMES)
        name = f"{first} {last}"
        if name not in used or len(used) >= len(FIRST_NAMES) * len(LAST_NAMES):
            break
    if name in used:
        name = f"{name} {i}"
    used.add(name)
    return first, last, name


def _deal_rows(
    count: int,
    size: str,
    org_rows: list[Row],
    contact_rows: list[Row],
    today: date,
    now: datetime,
    rng: random.Random,
) -> tuple[list[Row], list[Row]]:
    """The deals, and the stage changes that got each one where it is."""
    by_org: dict[int, list[int]] = {o["id"]: [] for o in org_rows}
    for contact in contact_rows:
        by_org[contact["organization_id"]].append(contact["id"])
    stage_plan = [stage for stage, n in _stage_counts(count).items() for _ in range(n)]
    late_left = max(5, count // 20)
    closed_so_far = {"won": 0, "lost": 0}

    names = DEAL_NAMES[:]
    rng.shuffle(names)
    deal_rows: list[Row] = []
    stage_changes: list[Row] = []
    for i, stage in enumerate(stage_plan):
        deal_id = i + 1
        org = rng.choice(org_rows)
        people = by_org[org["id"]]
        contact_id = rng.choice(people) if people and rng.random() > 0.08 else None
        value = _money(rng)

        if stage in CLOSED_STAGES:
            close, reached, created_day = _closed_deal_dates(stage, closed_so_far[stage], size, today, rng)
            closed_so_far[stage] += 1
        else:
            late = late_left > 0 and rng.random() < 0.15
            if late:
                late_left -= 1
            close, reached, created_day = _open_deal_dates(stage, late, today, rng)
        created = _at(min(created_day, today), rng)

        moves = _stage_changes(deal_id, contact_id, stage, reached, created, close, now, rng)
        stage_changes += moves
        deal_rows.append(
            {
                "id": deal_id,
                "name": names[i % len(names)],
                "organization_id": org["id"],
                "contact_id": contact_id,
                "stage": stage,
                "furthest_stage": reached,
                "value": value,
                "probability": _probability(stage, rng),
                "close_date": close,
                "created_at": created,
                "updated_at": moves[-1]["occurred_at"] if moves else created,
            }
        )
    return deal_rows, stage_changes


def _closed_deal_dates(stage: str, n: int, size: str, today: date, rng: random.Random) -> tuple[date, str, date]:
    """Close date, furthest open stage and creation day of the `n`th Won or Lost deal.

    They're spread over the last 12 months, and the first few of each fall in the last 30 days.
    """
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
    return close, reached, close - timedelta(days=rng.randint(20, 120))


def _open_deal_dates(stage: str, late: bool, today: date, rng: random.Random) -> tuple[date, str, date]:
    """Close date, furthest stage and creation day of an open deal, closing in the past if `late`."""
    if late:
        close = today - timedelta(days=rng.randint(1, 20))
    else:
        close = today + timedelta(days=rng.randint(5, 160))
    created_day = today - timedelta(days=rng.randint(5 + 8 * OPEN_STAGES.index(stage), 200))
    if created_day > close:
        created_day = close - timedelta(days=rng.randint(10, 60))
    return close, stage, created_day


def _stage_changes(
    deal_id: int,
    contact_id: int | None,
    stage: str,
    reached: str,
    created: datetime,
    close: date,
    now: datetime,
    rng: random.Random,
) -> list[Row]:
    """Timeline entries for each move: New, then each open stage up to the furthest, then Won or Lost."""
    path = list(OPEN_STAGES[: OPEN_STAGES.index(reached) + 1])
    if stage in CLOSED_STAGES:
        path.append(stage)
    moves = list(pairwise(path))
    end = _at(close, rng) if stage in CLOSED_STAGES else now - timedelta(hours=rng.randint(2, 72))
    end = max(end, created + timedelta(hours=len(moves) + 1))
    span = (end - created) / (len(moves) + 1)
    rows = []
    for step, (frm, to) in enumerate(moves, start=1):
        moved = created + span * step if to not in CLOSED_STAGES else end
        moved = _clamp(moved, now - timedelta(minutes=5))
        rows.append(
            {
                "type": "stage_change",
                "deal_id": deal_id,
                "contact_id": contact_id,
                "description": f"Moved from {LABELS[frm]} to {LABELS[to]}",
                "from_stage": frm,
                "to_stage": to,
                "occurred_at": moved,
                "follow_up_date": None,
                "follow_up_done": False,
                "created_at": moved,
                "updated_at": moved,
            }
        )
    return rows


def _probability(stage: str, rng: random.Random) -> int:
    """The stage's usual probability, nudged up or down on about one open deal in eight."""
    probability = USUAL_PROBABILITY[stage]
    if stage in OPEN_STAGES and rng.random() < 0.12:
        probability = max(5, min(95, probability + rng.choice((-15, -10, 10, 15))))
    return probability


def _order_columns(deal_rows: list[Row]) -> None:
    """Number each column: open stages by close date, Won and Lost newest first."""
    for stage in STAGE_MIX:
        column = [d for d in deal_rows if d["stage"] == stage]
        column.sort(key=lambda d: d["close_date"], reverse=stage in CLOSED_STAGES)
        for pos, d in enumerate(column, start=1):
            d["position"] = float(pos)


def _other_activity_rows(
    count: int,
    deal_rows: list[Row],
    contact_rows: list[Row],
    today: date,
    now: datetime,
    rng: random.Random,
) -> list[Row]:
    """Notes, calls and emails, on contacts, deals or both. The first ones carry follow-ups."""
    contact_by_id = {c["id"]: c for c in contact_rows}
    with_contact = [d for d in deal_rows if d["contact_id"]]
    follow_ups_overdue = max(4, count // 30)
    follow_ups_soon = max(8, count // 20)
    rows = []
    for n in range(count):
        kind = rng.choice(("note", "call", "call", "email", "email"))
        deal_id, contact_id = _activity_subject(deal_rows, with_contact, contact_rows, rng)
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
        rows.append(
            {
                "type": kind,
                "deal_id": deal_id,
                "contact_id": contact_id,
                "description": description,
                "occurred_at": occurred,
                "follow_up_date": follow_up,
                "follow_up_done": done,
                "from_stage": None,
                "to_stage": None,
                "created_at": occurred,
                "updated_at": occurred,
            }
        )
    return rows


def _activity_subject(
    deal_rows: list[Row], with_contact: list[Row], contact_rows: list[Row], rng: random.Random
) -> tuple[int | None, int | None]:
    """The deal and contact an activity is about: both, a deal alone or a contact alone."""
    roll = rng.random()
    if roll < 0.55 and with_contact:
        deal = rng.choice(with_contact)
        return deal["id"], deal["contact_id"]
    if roll < 0.7:
        return rng.choice(deal_rows)["id"], None
    return None, rng.choice(contact_rows)["id"]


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
