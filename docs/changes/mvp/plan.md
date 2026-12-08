# Accountable MVP: Plan

> The MVP's plan, kept as a record of how it was built. It refers to the spec as it was then (including its section 8, build order, since removed). `docs/spec.md` describes the product as it is now.

How the MVP in `docs/changes/mvp/intent.md` gets built, following `docs/spec.md` and the chosen design (mockup D in `docs/mockups/`). It follows the spec's build order (section 8). The one change is a throwaway speed test of the pipeline board early on, because that is the biggest risk.

The IDs in backticks (`R-…` for requirements, `C1` to `C12` for concerns) are the ones in `docs/spec.md`. Each phase lists the IDs it delivers, each test lists the IDs it covers, and section 5 checks that every ID has both.

---

## 1. Files that change

Everything is new except the two docs at the bottom. `README.md` stays as it is.

### Repo root
| File | What it is |
|---|---|
| `package.json`, `package-lock.json` | npm workspace (`frontend`), scripts `dev`, `test`, `seed`, plus `concurrently` and `@playwright/test` |
| `pyproject.toml`, `uv.lock` | Python 3.12 project: FastAPI, Uvicorn, SQLAlchemy, Pydantic; pytest and httpx for tests |
| `playwright.config.ts` | Uses the installed Chrome, starts the backend and frontend on test ports with a test database |
| `tsconfig.json` | TypeScript settings for `e2e/` |
| `.gitignore` | Adds `node_modules/`, `.venv/`, `backend/data/`, test databases, Playwright reports |
| `scripts/` | Small cross-platform Node scripts behind the npm commands, if `package.json` one-liners aren't enough (e.g. `test.mjs` to run the three suites in turn) |

Code is grouped by business area, as set out in `R-CMD-01`. Each feature lives in one file or folder, with plain functions that take a database connection and thin route handlers on top, so tests can call either. Only two shared helpers are planned, because each would otherwise be repeated four or more times: the backend list helper and the frontend data table. There's no repository layer, no base CRUD class and no service interfaces.

### Backend: `backend/accountable/`
| File | What it is |
|---|---|
| `__init__.py` | Package marker |
| `main.py` | FastAPI app; mounts the CRM router under `/api`; seeds the database on start-up if the file is new |
| `config.py` | Database path (from `ACCOUNTABLE_DB`, default `backend/data/accountable.db`), local time zone, and `today()` / `now()` so tests can fix the date |
| `db.py` | SQLAlchemy Core engine and metadata, `PRAGMA foreign_keys=ON` (the only SQLite-specific code), a transaction helper, and the shared list helper for search, sort and paging |
| `crm/__init__.py` | The one CRM router, collecting the routers below (`R-API-18`) |
| `crm/tables.py` | The four tables, constraints and indexes, kept together so modules can import each other's tables without circular imports |
| `crm/stages.py` | Stage list, order, usual probabilities, open/closed |
| `crm/organizations.py` | Request and response models, queries (create, read, update, list, delete-impact, delete) and routes |
| `crm/contacts.py` | The same for contacts, plus the options list for pickers and the organization-change rule |
| `crm/deals.py` | The same for deals, plus the one stage-change function (probability, furthest stage, close date, timeline entry) and fractional positions with renumbering |
| `crm/activities.py` | The same for activities, including the read-only stage-change entries |
| `crm/pipeline.py` | Board data and the move route (uses the stage-change and position functions in `deals.py`) |
| `crm/dashboard.py` | Monthly figures, funnel, KPIs, recent activity, follow-ups |
| `seed.py` | `python -m accountable.seed`: deletes and rebuilds the database with the demo data; names and wording kept at the top of the file |

### Backend tests: `backend/tests/`
`conftest.py` (temporary database per test, fixed "today", API client, a small known data set, a full-size data set) and one test file per area (listed under Proof). Tests for a later area such as ERP would go in their own folder.

### Frontend: `frontend/`
| File | What it is |
|---|---|
| `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html` | Vite + React + TypeScript; `/api` proxied to the backend; Vitest set up |
| `src/main.tsx`, `src/App.tsx` | Entry point, routes, query client |
| `src/styles/tokens.css`, `global.css` | Brand colors, text shades, stage colors, radius, shadow, fonts (via `@fontsource`) |
| `src/lib/api.ts` | Fetch wrapper: JSON, cents, error messages |
| `src/lib/format.ts` | Money and date formatting |
| `src/lib/queryKeys.ts` | Every query key in one place, and which ones each change refreshes (a pipeline move refreshes the board, the deals list and the dashboard) |
| `src/ui/` | Shared components: Layout, Sidebar, PageHeader, Panel, Button, Badge, Dialog, ConfirmDelete, DataTable (TanStack Table: sortable headings, paging, row actions, URL state), SearchBox, EmptyState |
| `src/features/organizations/` | Table page, record page, form, `api.ts` (types and query hooks) |
| `src/features/contacts/` | Table page with status tabs, record page, form with the organization warning, StatusBadge, `api.ts` |
| `src/features/deals/` | Table page, record page, form, `stages.ts` (stage order, colors, probabilities, late check), `api.ts` |
| `src/features/activities/` | Timeline and its entries, activity form, `api.ts` |
| `src/features/pipeline/` | Pipeline page, Board, Column, DealCard, drag overlay (dnd-kit), `api.ts` |
| `src/features/dashboard/` | Dashboard page and its panels and charts (Recharts), `api.ts` |
| `src/**/*.test.ts(x)` | Vitest tests next to the code they test |

### End-to-end: `e2e/`
`fixtures.ts` (resets the test database before each test, fails a test on any console error) and one spec file per area (listed under Proof).

### Docs
| File | Change |
|---|---|
| `docs/STATUS.md` | Updated at the end of each phase; "How to run" filled in |
| `docs/spec.md` | Only if something in the plan turns out to need a spec change, with a note saying so |

---

## 2. Order of work

Each phase ends with `npm test` passing and a short `docs/STATUS.md` update. A phase isn't started until the one before it passes.

### Phase 1: Scaffolding
**Spec IDs:** R-CMD-01, R-CMD-02, R-CMD-03, R-UI-01, R-TEST-01, R-TEST-02, R-TEST-03 (each suite set up and running), C3

- Root `package.json` with the workspace and the three scripts, `pyproject.toml` with uv, an empty Vite app, a "hello" API route.
- `npm run dev` starts both, and the page fetches from the API through the proxy.
- `npm test` runs one placeholder test in each of pytest, Vitest and Playwright.
- Check all of this on Windows (this machine) with paths and process shutdown in mind, so Mac and Linux are less likely to break.

**Done when:** `npm install` then `npm run dev` shows the placeholder page; `npm test` passes.

### Phase 2: Data and sample data
**Spec IDs:** R-DATA-01 to R-DATA-09, R-SEED-01 to R-SEED-06, R-CMD-04, C4, C10 (`today()` / `now()`), C12

- Engine and transaction helper in `db.py`; tables, constraints and indexes in `crm/tables.py`; stage constants; `today()` / `now()` in `config.py`.
- Queries kept portable from the first line (`R-DATA-09`).
- Seed with demo-sized data, dates relative to today, deals with consistent stage history and `furthest_stage`, follow-ups overdue and upcoming.
- Seed on first start; `npm run seed` rebuilds.
- Full-size data generator for tests (5,000 contacts, 2,000 deals).

**Done when:** seed tests pass and the data looks believable when browsed with a SQLite viewer.

### Phase 3: API and business rules
**Spec IDs:** R-API-01 to R-API-18, R-RULE-01 to R-RULE-11, C5, C6 (backend), C7, C8 (backend), C11 (backend), R-TEST-04 (API speed)

- The CRM router and the shared list helper.
- CRUD for the four record types, with validation and plain error messages.
- List endpoints with search, sort, paging and filters; row data the tables need.
- Stage-change rules, main contact must belong to the deal's organization, contact moving organization (Concern 6).
- Delete-impact and the three delete rules, each in one transaction.
- Pipeline endpoint and move with fractional positions.
- Dashboard endpoint.
- Speed check of list and search endpoints against the full-size data.

**Done when:** every backend test listed under Proof passes, including the speed checks.

### Phase 4: Frontend foundations and pipeline speed test
**Spec IDs:** R-UI-02 to R-UI-06, R-BRAND-01 to R-BRAND-06, C1, C2, C9 (speed test), C10 (frontend dates)

- Brand tokens, bundled fonts, the mockup D shell (sidebar, page header, panels).
- API client, query hooks, money and date helpers.
- **Throwaway speed test:** a bare dnd-kit board with ~800 cards from the full-size data, dragging between and within columns. Decide here whether columns need virtualising (Concern 9), before the real board is built.

**Done when:** the shell matches the mockup by eye, helper tests pass, and the board approach is decided and noted in `docs/STATUS.md`.

### Phase 5: Tables, record pages, forms and deletes
**Spec IDs:** R-TBL-01 to R-TBL-06, R-REC-01 to R-REC-03, R-FORM-01, R-FORM-02, R-FORM-03, R-FORM-05, R-DEL-01, C6 (warning), C8 (form)

- Shared DataTable in `ui/`; Organizations, Contacts (status tabs) and Deals (late badge) tables.
- Record pages with linked records.
- Forms in dialogs, including the deal form's organization/contact narrowing and stage/probability behaviour.
- Delete confirmation with the impact text, and the blocked organization delete.

**Done when:** end-to-end tests for tables, record pages and deletes pass.

### Phase 6: Activities and timelines
**Spec IDs:** R-REC-04, R-FORM-04, C5 (timeline), C11 (picker)

- Activity form from contact and deal pages; edit and delete for note/call/email.
- Timelines, newest first, with stage changes shown.
- Mark a follow-up done.

**Done when:** end-to-end tests for activities and follow-ups pass.

### Phase 7: Pipeline board
**Spec IDs:** R-PIPE-01 to R-PIPE-08, C9

- Real board per mockup D: column heads with totals and share bar, cards, late badge, compact Won/Lost cards.
- Drag between and within columns with an immediate update to the figures, saved through the move endpoint, rolled back with a message if refused.
- "Add deal" in each column.
- Keyboard dragging.

**Done when:** end-to-end pipeline tests pass and dragging with full-size data has no visible lag.

### Phase 8: Dashboard
**Spec IDs:** R-DASH-01 to R-DASH-09

- KPI tiles, line chart, funnel, bar chart, open pipeline panel, follow-ups and recent activity, laid out as in mockup D.
- Figures refresh after a deal is won or a follow-up is added.

**Done when:** dashboard end-to-end tests pass and the page matches the mockup by eye.

### Phase 9: Finish
**Spec IDs:** R-SCOPE-01, R-SCOPE-02, R-TEST-04 (full run), R-TEST-05, C3 ("How to run" written)

- Full end-to-end run, the speed checks, and a manual pass of every section and action in Chrome, checking each screen by eye with the console open (success criterion 9).
- Fix what the manual pass finds.
- `docs/STATUS.md`: how to run, what's done, anything left over.

**Done when:** every success criterion in `docs/changes/mvp/intent.md` has been checked and noted as met.

---

## 3. Risks

| Risk | Why it matters | What we'll do |
|---|---|---|
| Pipeline slow with full-size data | Hundreds of cards per column; dnd-kit and list virtualisation don't mix easily | Speed test in Phase 4 before building the real board; compact cards; virtualise columns only if needed |
| Drag-and-drop flaky in end-to-end tests | dnd-kit listens to pointer events, and fast synthetic drags can be missed | Use Playwright mouse moves in small steps, wait for the move request to finish, then check order after a reload |
| Card order goes wrong over time | Fractional positions lose precision after many moves in the same spot | Renumber a column when the gap gets too small; test it with hundreds of moves |
| Dates off by a day | UTC timestamps vs local "today", month boundaries, late deals at midnight | All date logic goes through `today()` / `now()` in `config.py` and `lib/format.ts`; tests with a fixed today, including the last and first day of a month |
| SQLite-only code makes the move to Postgres (Supabase) expensive | The tech stack plans Supabase later; SQLite date functions and raw SQL don't carry over | SQLAlchemy Core only, date logic in Python, SQLite settings only in `db.py` (`R-DATA-09`); a test fails on anything SQLite-only |
| Structure grows messy as areas are added | Post-MVP the app grows into a Business OS | Group by business area (`R-CMD-01`); split a file into a folder only when it gets too big; add new areas alongside `crm/`, not inside it |
| Dashboard figures don't match the data | Several aggregates, easy to get subtly wrong | Work them out in SQL from one service; test against a small hand-checked data set |
| Funnel and stage history get out of step | `furthest_stage` and stage-change entries must change together | One function applies every stage change, inside one transaction; tests cover board moves and form edits |
| Delete rules leave orphaned or lost records | Three different rules, with activities that can belong to two records | One transaction per delete; a test for each case in the intent |
| Search slow at 5,000 contacts | `LIKE '%term%'` can't use an index | Measure in Phase 3; 5,000 rows should be fine; consider SQLite full-text search only if measurements say so |
| Commands behave differently on Windows, Mac and Linux | Paths, shell syntax, stopping two processes together | npm scripts with `concurrently` and small Node scripts instead of shell syntax; tested on Windows here |
| End-to-end tests need Chrome installed | `npm test` fails on a machine without it | Say so in `docs/STATUS.md` prerequisites |
| Tests touch real data | Would break "every change is kept" | Separate database path for every test run, set in config and checked in a test |
| Screens drift from the brand or the mockup | Easy to slip into library defaults (Recharts colors, Radix styles) | Brand tokens from day one; compare each screen with the mockup screenshot by eye during each phase |
| Contact changing organization (Concern 6) | Clears the main contact on deals, which is easy to miss | Warning in the form that lists the affected deals; backend and end-to-end tests |

---

## 4. Proof

The MVP is proven by the tests below, all run by `npm test`, plus the manual pass in Phase 9. "Covers" lists the spec IDs each test proves, and SC1 to SC9 are the success criteria in `docs/changes/mvp/intent.md`. Tests marked **new** were added after the traceability check found gaps.

### Backend unit tests (pytest, `backend/tests/`)
| File | What it proves | Covers |
|---|---|---|
| `test_project_setup.py` **new** | `package.json` has `dev`, `test` and `seed` scripts and the `frontend` workspace; the repo layout matches the spec, grouped by business area; `frontend/package.json` has the chosen libraries and the `@fontsource` fonts; `docs/STATUS.md` lists the prerequisites and `npm run dev` | R-CMD-01 to R-CMD-04, R-UI-01, R-UI-03, C2, C3 |
| `test_portability.py` **new** | No raw SQL and no SQLite-only functions anywhere in `backend/accountable/`; SQLite-specific settings appear only in `db.py`; every query also compiles for the PostgreSQL dialect | R-DATA-09 |
| `test_db_schema.py` **new** | Four tables with the columns, types, defaults and required fields in the spec; foreign keys switched on; `created_at` / `updated_at` set; the contact-or-deal check constraint; the indexes exist; usual probabilities per stage | R-DATA-01 to R-DATA-08 |
| `test_api_basics.py` **new** | Routes are under `/api`; money in and out as integer cents; validation errors and refusals return the right status with a plain `detail` message; create, update and delete return the right status codes; every CRM route is mounted through the one CRM router | R-API-01, R-API-06, R-API-18 |
| `test_seed.py` | Seed builds every record type; contacts at every status; deals at every stage; Won/Lost spread over 12 months and some in the last 30 days; late deals; overdue and upcoming follow-ups; same data every run; `furthest_stage` matches the stage history; a new database is seeded on start-up; the seed command rebuilds it | R-SEED-01 to R-SEED-06, R-CMD-04, C4, C12 (SC1, SC2) |
| `test_organizations.py` | Create needs a name; read with contacts and deals; update; list rows include contact and deal counts | R-DATA-02, R-API-04, R-API-05, R-API-06 (SC2, SC3) |
| `test_contacts.py` | Create needs name and organization; status defaults to lead; status filter; options list for pickers; changing organization clears main contact on that contact's deals | R-DATA-03, R-API-02, R-API-08, R-RULE-11, C6 (SC2, SC3) |
| `test_deals.py` | Create needs name, organization and value; main contact must work at the deal's organization; changing organization clears a contact who doesn't; `is_late` and expected revenue are right | R-DATA-04, R-RULE-05, R-RULE-06, R-RULE-11 (SC2, SC4) |
| `test_stage_change.py` | New stage sets the usual probability; a probability sent with the stage change is kept; a hand-set probability stays until the stage changes; Won/Lost set close date to today; reopening keeps the close date; `furthest_stage` goes up but never down; a "Moved from X to Y" entry is created, linked to the deal and its main contact | R-RULE-01 to R-RULE-04, C4, C7, C8 (SC4, SC6) |
| `test_activities.py` | Needs type, description and a contact or deal; can link both, **including a contact and deal at different organizations**; timeline newest first; follow-up and done; stage-change entries can't be edited or deleted on their own | R-DATA-06, R-DATA-07, R-API-02, C5, C11 (SC6) |
| `test_delete_rules.py` | Organization with contacts or deals is refused and lists them; contact delete clears main contact on deals, deletes their own activities, keeps shared activities on the deal; deal delete deletes its own activities, keeps shared ones on the contact; a failure part-way leaves nothing changed; delete-impact text matches what happens | R-RULE-07 to R-RULE-10, R-API-07 (SC2) |
| `test_search_sort_paging.py` | Search matches the fields in the spec (including organization and contact names); every sortable column sorts both ways; 50 rows a page; totals and pages are right; filters work | R-API-02, R-API-03, R-TBL-02 (SC2) |
| `test_positions.py` | Moves within a column and between columns land in the right place; renumbering after hundreds of moves in one spot keeps order | R-API-10 (SC4) |
| `test_pipeline.py` | Board has open deals and only Won/Lost closed in the last 30 days, in position order; column and board totals and expected revenue are right; **a new deal created with a stage goes to the top of that column** | R-API-09, R-API-11, R-RULE-06 (SC4) |
| `test_dashboard.py` | Against a hand-checked data set: monthly won count and revenue for the last 12 months; open pipeline by stage; funnel; KPIs including win rate and late count; last 15 activities in order; follow-ups overdue first then the next 14 days; figures change after a deal is won or a follow-up is added | R-API-12 to R-API-17, C4 (SC7) |
| `test_dates.py` | Today, this month and the last 30 days are worked out in the local time zone, including month and year boundaries; timestamps stored in UTC | C10 (SC6, SC7) |
| `test_isolation.py` | Tests never use the real database path | R-DATA-01 |
| `test_performance.py` | With 5,000 contacts and 2,000 deals: list, search and sort under 300 ms; pipeline endpoint under 300 ms | R-TEST-04, R-API-02, C9 (SC5) |

### Frontend unit tests (Vitest, next to the code)
| File | What it proves | Covers |
|---|---|---|
| `lib/format.test.ts` | Money: `$12,500`, compact `$1.2M` and `$28K`, zero, cents dropped. Dates: short dates, "'27" year on cards, relative times, local time zone | R-BRAND-06, C10, R-PIPE-03 |
| `features/deals/stages.test.ts` | Stage order, colors and usual probabilities match the spec; Raspberry isn't a stage color; late only when open and past close date, never for Won/Lost | R-DATA-05, R-BRAND-03, C1, R-RULE-05 |
| `lib/queryKeys.test.ts` **new** | Each change refreshes the queries it affects (e.g. a deal move refreshes the board, the deals list and the dashboard) | R-UI-02 |
| `ui/Sidebar.test.tsx` **new** | Five sections in order; the current page is marked active | R-UI-04 |
| `features/contacts/StatusBadge.test.tsx` **new** | Lead is Marigold, Qualified is Cerulean, Customer is Sea Green, each with readable text | R-BRAND-04 |
| `features/deals/DealForm.test.tsx` | Required fields marked and errors in plain words; picking an organization narrows contacts and clears one who doesn't work there; changing stage fills the usual probability; a typed probability is kept; value entered in dollars | R-FORM-01, R-FORM-02, R-FORM-03, C8 |
| `features/contacts/ContactForm.test.tsx` | Required fields; email format; warning listing affected deals when changing organization | R-FORM-01, R-FORM-05, C6 |
| `features/activities/ActivityForm.test.tsx` | Needs a contact or deal; follow-up date optional; pre-filled from where it was opened; **opened from a deal, the contact picker lists that organization's contacts first** | R-FORM-04, C11 |
| `ui/ConfirmDelete.test.tsx` | Shows the impact text; no Delete button when an organization can't be deleted, with its contacts and deals listed as links | R-DEL-01 |
| `ui/DataTable.test.tsx` | Search waits 250 ms after typing; clicking a heading sorts and flips direction; row actions; search, sort and filter kept in the URL | R-TBL-01, R-TBL-06 |
| `features/pipeline/Board.test.tsx` | Moving a card updates column and board totals straight away and rolls back with a message if the server refuses | R-PIPE-05 |

### End-to-end tests (Playwright with installed Chrome, `e2e/`)
Every test fails if the browser console shows an error (SC9).

| File | What it proves | Covers |
|---|---|---|
| `start.spec.ts` | App opens on the dashboard with sample data; every section shows data; sidebar and page header match the shell | R-SEED-06, R-UI-04, R-UI-05 (SC1, SC8) |
| `offline.spec.ts` **new** | With every request outside localhost blocked, all pages load and the three brand fonts are in use | C2, R-BRAND-01 |
| `layout.spec.ts` **new** | At 1280px and 1024px wide, every page works with no sideways scrolling of the page | R-UI-06 |
| `organizations.spec.ts` | Add, search, sort, edit, delete; organization page shows its contacts and deals and pre-fills new ones; blocked delete lists what's linked | R-TBL-01, R-TBL-03, R-REC-01, R-DEL-01, R-RULE-07 (SC2, SC3) |
| `contacts.spec.ts` | Add a lead, a qualified contact and a customer; status tabs filter; search, sort, edit; organization change warning; delete with impact text and the result on deals and activities; contact page shows organization, deals and timeline | R-TBL-04, R-REC-02, R-FORM-05, R-RULE-08, R-RULE-11 (SC2, SC3, SC6) |
| `deals.spec.ts` | Add, search, sort, edit, delete; organization narrows the contact list; stage change in the form fills probability; late deals stand out; deal page shows details and timeline | R-TBL-05, R-REC-03, R-FORM-02, R-FORM-03, R-RULE-05, R-RULE-09 (SC2, SC3, SC4) |
| `persistence.spec.ts` | Changes survive a reload and a backend restart; table view (search, sort, filter) survives a reload; the seed command brings back the sample data | R-DATA-01, R-TBL-06, R-CMD-04, R-SEED-06 (SC2) |
| `pipeline.spec.ts` | Header figures; six columns with totals; cards show value, name, organization, initials and date; drag to another column changes stage and probability, also shown in the Deals table; drop higher or lower in the same column keeps its place after reload; totals change at once; **"Add deal" in a column puts the deal at the top of that column at that stage**; Won/Lost set today's date and only show the last 30 days; late cards stand out; clicking a card opens the deal; **moving a card with the keyboard** | R-PIPE-01 to R-PIPE-03, R-PIPE-05 to R-PIPE-08, R-API-11, R-RULE-01, R-RULE-03 (SC4) |
| `activities.spec.ts` | Log a note, call and email on a contact and on a deal; one linked to both shows in both timelines, newest first; edit and delete; a stage change adds a timeline entry that can't be edited; contact picker on a deal lists that organization first | R-REC-04, R-FORM-04, R-RULE-04, C5, C11 (SC6) |
| `dashboard.spec.ts` | Header, KPI tiles, line chart, funnel, bar chart and open pipeline panel present; figures match the API; winning a deal and adding a follow-up change the dashboard; follow-ups show overdue first and disappear when marked done; recent activity shows the latest entries | R-DASH-01 to R-DASH-08 (SC6, SC7, SC8) |
| `performance.spec.ts` | With full-size data: table search and sort respond in under 300 ms; pipeline loads and a drag completes without visible lag | R-TEST-04, C9 (SC5) |

### Manual pass (Phase 9)
Someone uses every section and action in Chrome the way a salesperson would, with the console open, and writes the results in `docs/STATUS.md`. The checklist covers what tests can't judge:
- dashboard and pipeline compared with the mockup D screenshots, including the dragging look (R-PIPE-04)
- every screen follows the brand: fonts, colors and text contrast, panels, tone and empty states (R-BRAND-01 to R-BRAND-06, R-UI-05)
- charts follow the dataviz guidance (R-DASH-09)
- everything in scope is there, and nothing out of scope was built (R-SCOPE-01, R-SCOPE-02)

This covers R-TEST-05 and SC8 and SC9.

---

## 5. Traceability

Every spec ID, the phase that delivers it, and what proves it. "Manual" means the Phase 9 manual pass. No ID is left without a phase or a proof.

How to keep this true: when the spec gains an ID, add a row here and a test for it before the phase that delivers it starts. Before calling the MVP done, check that every ID in `docs/spec.md` appears in this table (`grep -o` on both files and compare).

### Concerns
| ID | Decision | Phase | Proof |
|---|---|---|---|
| C1 | Stage colors; Raspberry only for late and overdue | 4 | `stages.test.ts`, Manual |
| C2 | Fonts bundled, work offline | 4 | `test_project_setup.py`, `offline.spec.ts` |
| C3 | Prerequisites documented; `npm run dev` | 1, 9 | `test_project_setup.py` |
| C4 | `furthest_stage` drives the funnel | 2, 3 | `test_seed.py`, `test_stage_change.py`, `test_dashboard.py` |
| C5 | Stage changes are system-only and read-only | 3, 6 | `test_activities.py`, `activities.spec.ts` |
| C6 | Contact changing organization: warning, then main contact cleared | 3, 5 | `test_contacts.py`, `ContactForm.test.tsx` |
| C7 | Reopening keeps the close date | 3 | `test_stage_change.py` |
| C8 | Stage change in the form fills probability; typed value kept | 3, 5 | `test_stage_change.py`, `DealForm.test.tsx` |
| C9 | Pipeline speed; virtualise only if needed | 4, 7 | `test_performance.py`, `performance.spec.ts` |
| C10 | UTC timestamps; local today and month boundaries | 2, 4 | `test_dates.py`, `format.test.ts` |
| C11 | Cross-organization activity allowed; deal's organization listed first | 3, 6 | `test_activities.py`, `ActivityForm.test.tsx`, `activities.spec.ts` |
| C12 | `npm run seed` only; full-size data built by tests | 2 | `test_seed.py` |

### Scope, data and business rules
| ID | Requirement | Phase | Proof |
|---|---|---|---|
| R-SCOPE-01 | Everything in scope is built | 9 | Manual (and all tests) |
| R-SCOPE-02 | Nothing out of scope is built | 9 | Manual |
| R-DATA-01 | SQLite file, test database separate, foreign keys on, timestamps | 2 | `test_db_schema.py`, `test_isolation.py`, `persistence.spec.ts` |
| R-DATA-02 | organizations table | 2 | `test_db_schema.py`, `test_organizations.py` |
| R-DATA-03 | contacts table | 2 | `test_db_schema.py`, `test_contacts.py` |
| R-DATA-04 | deals table | 2 | `test_db_schema.py`, `test_deals.py` |
| R-DATA-05 | Usual probability by stage | 2 | `test_db_schema.py`, `stages.test.ts` |
| R-DATA-06 | activities table | 2 | `test_db_schema.py`, `test_activities.py` |
| R-DATA-07 | Contact-or-deal check constraint | 2 | `test_db_schema.py`, `test_activities.py` |
| R-DATA-08 | Indexes | 2 | `test_db_schema.py` |
| R-DATA-09 | Portable queries, ready for Postgres | 2, 3 | `test_portability.py` |
| R-RULE-01 | Stage change sets probability | 3 | `test_stage_change.py`, `pipeline.spec.ts` |
| R-RULE-02 | Stage change updates `furthest_stage` | 3 | `test_stage_change.py` |
| R-RULE-03 | Won/Lost set close date to today | 3 | `test_stage_change.py`, `pipeline.spec.ts` |
| R-RULE-04 | Stage change writes a timeline entry | 3 | `test_stage_change.py`, `activities.spec.ts` |
| R-RULE-05 | Late deal | 3 | `test_deals.py`, `stages.test.ts`, `deals.spec.ts` |
| R-RULE-06 | Expected revenue | 3 | `test_deals.py`, `test_pipeline.py` |
| R-RULE-07 | Organization delete refused while linked | 3 | `test_delete_rules.py`, `organizations.spec.ts` |
| R-RULE-08 | Contact delete rules | 3 | `test_delete_rules.py`, `contacts.spec.ts` |
| R-RULE-09 | Deal delete rules | 3 | `test_delete_rules.py`, `deals.spec.ts` |
| R-RULE-10 | Each delete in one transaction | 3 | `test_delete_rules.py` |
| R-RULE-11 | Contact or deal changing organization clears a main contact who no longer fits | 3 | `test_contacts.py`, `test_deals.py`, `contacts.spec.ts` |

### API
| ID | Requirement | Phase | Proof |
|---|---|---|---|
| R-API-01 | `/api`, JSON, cents, plain error messages | 3 | `test_api_basics.py` |
| R-API-02 | List parameters, filters, paging, response shape | 3 | `test_search_sort_paging.py`, `test_contacts.py`, `test_activities.py`, `test_performance.py` |
| R-API-03 | Search fields | 3 | `test_search_sort_paging.py` |
| R-API-04 | List row contents | 3 | `test_organizations.py` |
| R-API-05 | Record with linked records | 3 | `test_organizations.py` |
| R-API-06 | Create, update, delete | 3 | `test_api_basics.py`, `test_organizations.py` |
| R-API-07 | Delete-impact | 3 | `test_delete_rules.py` |
| R-API-08 | Contact options for pickers | 3 | `test_contacts.py` |
| R-API-09 | Pipeline endpoint | 3 | `test_pipeline.py` |
| R-API-10 | Move endpoint and positions | 3 | `test_positions.py` |
| R-API-11 | New deal from a column goes to the top | 3 | `test_pipeline.py`, `pipeline.spec.ts` |
| R-API-12 | Dashboard monthly figures | 3 | `test_dashboard.py` |
| R-API-13 | Dashboard open pipeline | 3 | `test_dashboard.py` |
| R-API-14 | Dashboard funnel | 3 | `test_dashboard.py` |
| R-API-15 | Dashboard KPIs | 3 | `test_dashboard.py` |
| R-API-16 | Recent activity | 3 | `test_dashboard.py` |
| R-API-17 | Follow-ups | 3 | `test_dashboard.py` |
| R-API-18 | One CRM router | 3 | `test_api_basics.py` |

### Frontend structure, layout and brand
| ID | Requirement | Phase | Proof |
|---|---|---|---|
| R-UI-01 | React, TypeScript, Vite, `/api` proxy | 1 | `test_project_setup.py`, `start.spec.ts` |
| R-UI-02 | Router; each change refreshes what it affects | 4 | `queryKeys.test.ts` |
| R-UI-03 | Chosen libraries | 4 | `test_project_setup.py` |
| R-UI-04 | Sidebar | 4 | `Sidebar.test.tsx`, `start.spec.ts` |
| R-UI-05 | Page header and panels | 4 | `start.spec.ts`, Manual |
| R-UI-06 | Works from 1280px, usable at 1024px | 4 | `layout.spec.ts` |
| R-BRAND-01 | Fonts | 4 | `offline.spec.ts`, Manual |
| R-BRAND-02 | Colors and text contrast | 4 | Manual |
| R-BRAND-03 | Stage colors | 4 | `stages.test.ts` |
| R-BRAND-04 | Contact status badge colors | 4, 5 | `StatusBadge.test.tsx` |
| R-BRAND-05 | Panels: rounded, no borders | 4 | Manual |
| R-BRAND-06 | Tone, money format, empty states | 4 | `format.test.ts`, Manual |

### Screens
| ID | Requirement | Phase | Proof |
|---|---|---|---|
| R-DASH-01 | Dashboard header | 8 | `dashboard.spec.ts` |
| R-DASH-02 | KPI tiles | 8 | `dashboard.spec.ts` |
| R-DASH-03 | Line chart | 8 | `dashboard.spec.ts` |
| R-DASH-04 | Funnel | 8 | `dashboard.spec.ts` |
| R-DASH-05 | Bar chart | 8 | `dashboard.spec.ts` |
| R-DASH-06 | Open pipeline panel | 8 | `dashboard.spec.ts` |
| R-DASH-07 | Follow-ups panel | 8 | `dashboard.spec.ts` |
| R-DASH-08 | Recent activity | 8 | `dashboard.spec.ts` |
| R-DASH-09 | Dataviz guidance | 8 | Manual |
| R-TBL-01 | Search, sort, new, row actions | 5 | `DataTable.test.tsx`, `organizations.spec.ts` |
| R-TBL-02 | Server-side paging | 5 | `test_search_sort_paging.py` |
| R-TBL-03 | Organizations columns | 5 | `organizations.spec.ts` |
| R-TBL-04 | Contacts columns and status tabs | 5 | `contacts.spec.ts` |
| R-TBL-05 | Deals columns and late badge | 5 | `deals.spec.ts` |
| R-TBL-06 | View kept in the URL | 5 | `DataTable.test.tsx`, `persistence.spec.ts` |
| R-REC-01 | Organization page | 5 | `organizations.spec.ts` |
| R-REC-02 | Contact page | 5 | `contacts.spec.ts` |
| R-REC-03 | Deal page | 5 | `deals.spec.ts` |
| R-REC-04 | Timeline | 6 | `activities.spec.ts` |
| R-FORM-01 | Dialog forms, required fields, plain errors | 5 | `DealForm.test.tsx`, `ContactForm.test.tsx` |
| R-FORM-02 | Deal form narrows contacts | 5 | `DealForm.test.tsx`, `deals.spec.ts` |
| R-FORM-03 | Deal form stage and probability | 5 | `DealForm.test.tsx`, `deals.spec.ts` |
| R-FORM-04 | Activity form | 6 | `ActivityForm.test.tsx`, `activities.spec.ts` |
| R-FORM-05 | Contact form organization warning | 5 | `ContactForm.test.tsx`, `contacts.spec.ts` |
| R-DEL-01 | Delete confirmation | 5 | `ConfirmDelete.test.tsx`, `organizations.spec.ts` |
| R-PIPE-01 | Pipeline header | 7 | `pipeline.spec.ts` |
| R-PIPE-02 | Columns | 7 | `pipeline.spec.ts` |
| R-PIPE-03 | Cards | 7 | `pipeline.spec.ts`, `format.test.ts` |
| R-PIPE-04 | Dragging look | 7 | Manual |
| R-PIPE-05 | Drag behaviour, instant totals, rollback | 7 | `Board.test.tsx`, `pipeline.spec.ts` |
| R-PIPE-06 | Add deal in a column | 7 | `pipeline.spec.ts` |
| R-PIPE-07 | Card opens the deal | 7 | `pipeline.spec.ts` |
| R-PIPE-08 | Keyboard dragging | 7 | `pipeline.spec.ts` |

### Sample data, commands and testing
| ID | Requirement | Phase | Proof |
|---|---|---|---|
| R-SEED-01 | Fixed seed, dates relative to today | 2 | `test_seed.py` |
| R-SEED-02 | Organizations | 2 | `test_seed.py` |
| R-SEED-03 | Contacts | 2 | `test_seed.py` |
| R-SEED-04 | Deals | 2 | `test_seed.py` |
| R-SEED-05 | Activities | 2 | `test_seed.py` |
| R-SEED-06 | Seeded on first start; seed command rebuilds | 2 | `test_seed.py`, `start.spec.ts`, `persistence.spec.ts` |
| R-CMD-01 | Repo layout, grouped by business area | 1 | `test_project_setup.py` |
| R-CMD-02 | `npm run dev` | 1 | `test_project_setup.py`, end-to-end suite (starts the app the same way) |
| R-CMD-03 | `npm test` runs all three suites | 1 | `test_project_setup.py` |
| R-CMD-04 | `npm run seed` | 2 | `test_project_setup.py`, `test_seed.py`, `persistence.spec.ts` |
| R-TEST-01 | Backend tests | 1–9 | The backend tests above |
| R-TEST-02 | Frontend tests | 1–9 | The frontend tests above |
| R-TEST-03 | End-to-end tests | 1–9 | The end-to-end tests above |
| R-TEST-04 | Performance check | 3, 9 | `test_performance.py`, `performance.spec.ts` |
| R-TEST-05 | Manual pass | 9 | Manual |
