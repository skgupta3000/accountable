# Accountable: Specification

What Accountable is and exactly how it behaves today: the problem it solves, its data, rules, API, screens, sample data, commands and tests. It's built on the stack in `docs/TECH_STACK.md` and styled per the brand skill (`.claude/skills/brand`).

This document is the authority on the product. Every change updates it, so it always describes the whole product as built. The reasons for a change and how it was built are in that change's folder, `docs/changes/<branch name>/`.

Every requirement has an ID in backticks, such as `R-RULE-03`, and each design decision has one too (`C1` to `C12`). A change's `plan.md` traces the IDs it adds or changes to the phase that delivers them and the test that proves them. New requirements get the next free number in their group; IDs are never reused.

---

## Product

### Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

### What Accountable is

A business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it is a complete sales CRM for one person, running on their own computer: a private Salesforce that does the everyday CRM essentials really well, and feels sharp, modern and professional.

It has five sections (Dashboard, Organizations, Contacts, Deals, Pipeline) over four kinds of record (organization, contact, deal, activity). Activities and follow-ups are logged against contacts and deals, and every stage change is recorded in the deal's timeline.

### Who uses it

- One salesperson, using Accountable on their own computer every day.
- A busy one: their data can grow to around 5,000 contacts and 2,000 deals, and tables, search and the pipeline stay quick at that size (`R-TEST-04`).
- No other systems are involved.

### Constraints

- It runs locally with one documented command (`R-CMD-02`) on Mac, Linux and Windows, and needs no internet connection to use (`C2`).
- Every change is kept: it's still there after a browser refresh and after a restart.
- One command resets the data to the sample data (`R-CMD-04`).
- Light mode only, for laptop and desktop screens (`R-UI-06`).

---

## Design decisions

Points the requirements alone don't settle, each with the decision the product follows.

1. `C1` **Six stages, five brand colors.** The brand gives five series colors, the pipeline has six stages, and Raspberry is also the alert color for late deals and overdue follow-ups.
   *Decision:* New = Sea Green, Qualified = Marigold, Proposal = Coral, Negotiation = Cerulean, Won = Midnight, Lost = a neutral slate (`#8A9EA5`). Raspberry is kept for "late" and "overdue" only, so it always means "needs attention".

2. `C2` **Fonts come from Google Fonts, but the app must work offline.** Loading them from Google's CDN would break the "no internet" rule.
   *Decision:* the fonts are bundled with `@fontsource` packages (Instrument Sans, Instrument Serif, JetBrains Mono) so they ship with the app.

3. `C3` **Getting started on a fresh machine.** `npm run dev` needs Node, uv and Google Chrome (for e2e tests) installed, plus `npm install` first.
   *Decision:* no installer or extra setup tooling. `docs/STATUS.md` lists the prerequisites and `npm run dev` is the documented command.

4. `C4` **The sales funnel needs history.** "How much value reaches each stage" can't be worked out from a deal's current stage alone, because Lost deals were lost at some stage.
   *Decision:* each deal stores `furthest_stage` (the furthest open stage it has reached), updated on every stage change. The funnel shows, for deals created in the last 12 months, the total value of deals that reached each stage. The sample data sets it sensibly.

5. `C5` **Stage-change entries vs. editable activities.** Activities can be edited and deleted, but if a user could edit the automatic "Moved from X to Y" entries, the history would be unreliable.
   *Decision:* stage changes are a fourth, system-only activity type (`stage_change`). They show in timelines and recent activity but can't be edited or deleted on their own. They go when their deal is deleted.

6. `C6` **Changing a contact's organization can break a deal.** A deal's main contact must work at the deal's organization. If the contact moves to another organization, their deals would break that rule.
   *Decision:* saving the contact warns which deals will lose them as main contact, then clears the main contact on those deals. Likewise, changing a deal's organization clears its main contact if they don't work there.

7. `C7` **Reopening a closed deal.** Moving to Won or Lost sets the close date to today; moving back to an open stage needs a rule too.
   *Decision:* the close date is left as it is; the user can edit it. If it's in the past, the deal shows as late, which is a useful prompt.

8. `C8` **Editing stage and probability in the same form.** "A probability set by hand is kept until the stage changes" is clear on the board, less so in the edit form.
   *Decision:* when the stage is changed in the form, the probability field updates to the stage's usual value. If the user then types a different probability before saving, their value is kept.

9. `C9` **Pipeline speed at 2,000 deals.** Open deals plus 30 days of closed deals can mean several hundred cards per column, and drag-and-drop libraries and list virtualisation don't mix easily.
   *Decision:* columns aren't virtualised; they show only some of their cards. Measured with the full-size data (about 1,270 cards), rendering every card froze the page for 230–370 ms when a drag started or crossed columns, and 50 cards per column brought the worst frame down to about 35–50 ms. So each column starts with 5 cards, as in mockup D, and "N more" adds up to 50 at a time. Column totals still count every deal.

10. `C10` **"Today", "this month" and "last 30 days" depend on the time zone.**
    *Decision:* "When it happened" and `created_at` / `updated_at` are stored as time-zone-aware timestamps (UTC) and shown in the user's local time. "Today", "this month" and "last 30 days" are worked out in the local time zone of the computer running the app. Close dates and follow-up dates are plain dates.

11. `C11` **Activity linked to a contact and a deal at different organizations.**
    *Decision:* allowed, but when logging from a deal, the contact picker lists that deal's organization's contacts first.

12. `C12` **Sample data size vs. performance testing.** Realistic sample data for a demo is much smaller than the 5,000 contacts / 2,000 deals target.
    *Decision:* one command, `npm run seed`, loads the demo-sized sample data (about 40 organizations, 200 contacts, 120 deals, 400 activities), with dates relative to today so it always looks current. The full-size set for performance checks is generated by the tests in their own database, never by a user command.

---

## 1. Scope

`R-SCOPE-01` In: the five sections (Dashboard, Organizations, Contacts, Deals, Pipeline), the four record types, activity logging with follow-ups, delete rules, sample data, reset command, light mode on laptop and desktop screens.

`R-SCOPE-02` Not built: sign-in, accounts, several users, dark mode, phone layout, AI, email/calendar/phone integrations, other currencies, extra reports, tags, custom fields, editable stages, import/export, access from other computers.

---

## 2. Data model

`R-DATA-01` SQLite file at `backend/data/accountable.db` (tests use their own file). Tables defined with SQLAlchemy Core. Foreign keys switched on (`PRAGMA foreign_keys=ON`). All ids are integers. `created_at` / `updated_at` on every table.

### organizations
`R-DATA-02`

| Column | Type | Required | Notes |
|---|---|---|---|
| id | int | yes | |
| name | text | yes | |
| website | text | no | |
| industry | text | no | free text, suggested from existing values |
| notes | text | no | |

### contacts
`R-DATA-03`

| Column | Type | Required | Notes |
|---|---|---|---|
| id | int | yes | |
| name | text | yes | |
| email | text | no | checked for a valid format if given |
| phone | text | no | |
| job_title | text | no | |
| organization_id | int → organizations | yes | `ON DELETE RESTRICT` |
| status | enum `lead`, `qualified`, `customer` | yes | defaults to `lead` |

A lead is a contact with the `lead` status; there's no separate list of leads.

### deals
`R-DATA-04`

| Column | Type | Required | Notes |
|---|---|---|---|
| id | int | yes | |
| name | text | yes | |
| organization_id | int → organizations | yes | `ON DELETE RESTRICT` |
| contact_id | int → contacts | no | main contact; `ON DELETE SET NULL`; must belong to the deal's organization (checked by the API) |
| stage | enum `new`, `qualified`, `proposal`, `negotiation`, `won`, `lost` | yes | defaults to `new` |
| furthest_stage | enum (open stages) | yes | for the funnel, see C4 |
| value | integer cents, USD | yes | ≥ 0 |
| probability | int 0–100 | yes | defaults to the stage's usual value |
| close_date | date | no | expected, or actual once Won/Lost |
| position | real | yes | order within its stage column |

`R-DATA-05` Usual probability by stage: New 10, Qualified 25, Proposal 50, Negotiation 75, Won 100, Lost 0.

### activities
`R-DATA-06`

| Column | Type | Required | Notes |
|---|---|---|---|
| id | int | yes | |
| type | enum `note`, `call`, `email`, `stage_change` | yes | `stage_change` is created by the system only |
| contact_id | int → contacts | one of the two | |
| deal_id | int → deals | one of the two | |
| description | text | yes | |
| occurred_at | datetime with time zone (UTC) | yes | defaults to now |
| follow_up_date | date | no | |
| follow_up_done | bool | yes | defaults to false |
| from_stage, to_stage | enum | stage_change only | |

`R-DATA-07` A check constraint makes sure at least one of `contact_id` / `deal_id` is set.

`R-DATA-08` Indexes on every foreign key, on `deals(stage, position)`, on `activities(follow_up_date, follow_up_done)`, and on the name/email columns used by search.

`R-DATA-09` Queries stay portable, so moving to Postgres (Supabase) later is a configuration change: SQLAlchemy Core only, no raw SQL, no SQLite-only functions (such as `strftime` or `julianday`). Date calculations are done in Python or with SQLAlchemy expressions that work on both. SQLite-only settings, such as switching on foreign keys, live in `db.py` and nowhere else.

### Business rules (enforced in the backend)
- **Stage change** (from the board or the edit form):
  - `R-RULE-01` set `probability` to the new stage's usual value (unless the form sent a different one, C8);
  - `R-RULE-02` update `furthest_stage`;
  - `R-RULE-03` if the new stage is Won or Lost, set `close_date` to today (reopening leaves it as it is, C7);
  - `R-RULE-04` write a `stage_change` activity "Moved from Proposal to Negotiation", linked to the deal and its main contact.
- `R-RULE-05` **Late deal**: stage is open (not Won/Lost) and `close_date` is before today.
- `R-RULE-06` **Expected revenue**: `value × probability / 100`, summed over open deals.
- `R-RULE-07` **Delete organization**: refused (HTTP 409) while it has contacts or deals; the response has a `detail` message plus `contacts` and `deals` lists.
- `R-RULE-08` **Delete contact**: deals with them as main contact get `contact_id = NULL`; their activities with no deal are deleted; activities also on a deal have `contact_id` cleared and stay on the deal.
- `R-RULE-09` **Delete deal**: its activities with no contact are deleted (including its stage changes); activities also on a contact have `deal_id` cleared and stay on the contact.
- `R-RULE-10` Every delete runs in one transaction.
- `R-RULE-11` **Contact changes organization**: the main contact is cleared on their deals at the old organization; a deal changing organization clears a main contact who doesn't work there (C6).

Only the essentials are required to save a record: an organization's name; a contact's name and organization; a deal's name, organization and value; an activity's type, description and at least one contact or deal.

---

## 3. Backend API

`R-API-01` FastAPI under `/api`, JSON in and out, Pydantic models for validation. Money travels as integer cents. Errors use HTTP status codes with a `detail` message the UI can show as-is.

`R-API-18` All CRM routes are mounted through one router in `backend/accountable/crm/__init__.py`, so sign-in can later be added there as a single dependency.

`R-API-19` `POST /api/test/reset?size=demo|full` puts the database back to the sample data (or the full-size data). It exists only when `ACCOUNTABLE_TEST_MODE=1`, for the end-to-end tests.

### List endpoints (tables)
`GET /api/organizations`, `/api/contacts`, `/api/deals`, `/api/activities`

`R-API-02` Query parameters: `q` (search), `sort` (column), `dir` (`asc`/`desc`), `page`, `page_size` (default 50), and filters: contacts `status`, `organization_id`; deals `stage`, `organization_id`, `contact_id`, `late=true`; activities `contact_id`, `deal_id`.
Response: `{ items: [...], total: n }`. Search, sort and paging happen in SQL, so tables stay quick at full size.

`R-API-03` Search looks at: organizations — name, website, industry; contacts — name, email, phone, job title, organization name; deals — name, organization name, contact name.

`R-API-04` List rows include what the table needs to show, e.g. a contact row includes its organization name; an organization row includes its contact and deal counts; a deal row includes organization name, contact name, expected revenue and `is_late`.

### Record endpoints
- `R-API-05` `GET /api/{type}/{id}` — the record plus its linked records (organization → contacts and deals; contact → organization, deals, timeline; deal → organization, contact, timeline).
- `R-API-06` `POST /api/{type}`, `PATCH /api/{type}/{id}`, `DELETE /api/{type}/{id}`.
- `R-API-07` `GET /api/{type}/{id}/delete-impact` — what deleting would do, for the confirm dialog (e.g. "2 deals will lose their main contact. 5 activities will be deleted. 1 activity stays on its deal.") or, for an organization, why it can't be deleted.
- `R-API-08` `GET /api/contacts/options` — a short list for pickers. Takes `organization_id` (only that organization's contacts), `prefer_organization_id` (that organization's contacts first, C11), `q` and `limit` (default 50, at most 200).

### Pipeline
- `R-API-09` `GET /api/pipeline` — open deals plus Won/Lost deals with `close_date` in the last 30 days, grouped by stage and ordered by `position`, each column with its count, total value and expected revenue, plus the board totals for open deals.
- `R-API-10` `POST /api/deals/{id}/move` — body `{ stage, before_id, after_id }`, where `before_id` is the card that will sit above and `after_id` the card below. The server sets `position` between the two neighbours (fractional ordering; it renumbers a column when the gap gets too small or two neighbours share a position) and applies the stage-change rules if the stage changed. Returns the updated deal.
- `R-API-11` New deals added from a column go to the top of that column.

### Dashboard
`GET /api/dashboard` returns, in one call:
- `R-API-12` `monthly`: for each of the last 12 months ending with the current month — deals won (count) and revenue won (sum of value), by `close_date`.
- `R-API-13` `pipeline`: per open stage — count, value, expected revenue; plus open totals.
- `R-API-14` `funnel`: per open stage — total value of deals created in the last 12 months that reached it (C4), plus how much was won.
- `R-API-15` `kpis`: revenue won this month and vs. last month, open pipeline value, expected revenue, win rate (won ÷ closed, last 12 months), count of late deals.
- `R-API-16` `recent_activity`: last 15 activities across all records, including stage changes.
- `R-API-17` `follow_ups`: not-done follow-ups, overdue first, then due in the next 14 days.

---

## 4. Frontend design

**Design reference:** mockup D in `docs/mockups/` (`d-dashboard.html`, `d-pipeline.html` and their screenshots). Other screens follow the same shell and style. Mockups A to C are kept for reference only.

### Structure
- `R-UI-01` React + TypeScript + Vite in `frontend/`. Vite proxies `/api` to the backend.
- `R-UI-02` React Router for pages; TanStack Query for fetching and caching (each change invalidates the queries it affects, so figures update straight away).
- `R-UI-03` TanStack Table for tables, dnd-kit for the board, Recharts for charts, React Hook Form + Zod for forms, Radix UI primitives for dialogs and menus, native `<select>` elements for pickers, date-fns for dates, lucide-react for icons.

### Layout
- `R-UI-04` Left sidebar, 232px wide (white panel running the full page height on the `#F0F4F5` page): Sea Green "A" logo and "Accountable" wordmark, then icon + label for Dashboard, Organizations, Contacts, Deals, Pipeline. Active item has a Sea Green tinted background and Midnight text.
- `R-UI-05` Main area: page title in Instrument Sans (28px, semibold), a primary action on the right ("New deal"), then content in white rounded panels with no outline and a soft shadow.
- `R-UI-06` Designed for widths from 1280px up; usable down to 1024px with no sideways page scroll.

### Brand application
- `R-BRAND-01` **Type**: Instrument Sans for everything; Instrument Serif for the occasional accent (e.g. the dashboard greeting line); JetBrains Mono for money, percentages, dates in tables and record ids, with tabular figures so columns line up.
- `R-BRAND-02` **Colors**: Midnight `#073B4C` for text. Primary buttons Sea Green with Midnight text. Links and info badges Cerulean. Late and overdue in Raspberry (white text on badges). Sea Green, Marigold and Coral are too bright for small text on white, so text uses darker shades (around `#037A5C`, `#8F5E00`, `#B4492A`), checked to meet 4.5:1 contrast.
- `R-BRAND-03` **Stage colors**: see C1. Used for stage badges, board column headers, chart series and the funnel.
- `R-BRAND-04` **Contact status badges**: Lead = Marigold, Qualified = Cerulean, Customer = Sea Green.
- `R-BRAND-05` **Panels**: rounded (14px), no borders, no single-edge accent borders, no rule across the top of the page. Gradients used sparingly, if at all (a soft fill under the line chart).
- `R-BRAND-06` **Tone**: short plain labels ("New deal", "Log activity", "Delete"), no exclamation marks, no jargon. Money always shown as US dollars: `$12,500`, compact `$1.2M` in charts and totals. Empty states say what to do next ("No deals yet. Add one to get started.").

### Dashboard
The landing page. As in `d-dashboard.png`, top to bottom:
- `R-DASH-01` **Header**: "Dashboard", a short Instrument Serif greeting ("Good morning.") with today's date, and "New deal".
- `R-DASH-02` **KPI tiles** (four across): revenue won this month (with last month's figure), open pipeline (with deal count), expected revenue, late deals (with a Raspberry "Needs attention" badge if more than zero).
- **Row 2**: `R-DASH-03` **line chart** of revenue won per month, last 12 months ending with the current month, marked "to date" for the current month (two-thirds width); `R-DASH-04` **sales funnel** as horizontal bars, one per stage from New to Won in stage colors, with value and deal count, and a line saying what share of the value was won (one-third width).
- **Row 3**: `R-DASH-05` **bar chart** of deals won per month (Marigold, current month in Coral); `R-DASH-06` **open pipeline** panel with a stacked bar of open value by stage and a table of deals, value and expected revenue per stage.
- **Row 4**: `R-DASH-07` **follow-ups**, overdue first with "Overdue" and the date in Raspberry, then upcoming; each with a checkbox to mark it done and a link to its contact or deal. `R-DASH-08` **Recent activity**, with a tinted icon by type, description, linked record and time. Each list shows its first 6, with "Show N more" for the rest and "Show fewer" to go back.
- `R-DASH-09` Charts use the dataviz guidance with brand colors swapped in: one series each so no legend, a tooltip on hover and a hidden table for screen readers.

### Tables (Organizations, Contacts, Deals)
- `R-TBL-01` Search box (debounced 250 ms), sortable column headings with an arrow showing direction, "New …" button, and an actions menu on each row (Edit, Delete). Clicking a row opens the record page.
- `R-TBL-02` Server-side paging, 50 rows a page, with total count.
- `R-TBL-03` Organizations: Name, Industry, Website, Contacts, Deals.
- `R-TBL-04` Contacts: Name, Organization, Job title, Email, Phone, Status. Status filter as tabs: All, Leads, Qualified, Customers.
- `R-TBL-05` Deals: Name, Organization, Contact, Stage, Value, Probability, Expected, Close date. Filter as tabs: All, each stage, Late. Late deals show a Raspberry "Late" badge and their close date in Raspberry.
- `R-TBL-06` Search term, sort and filter are kept in the URL, so refresh keeps the view.

### Record pages
- `R-REC-01` **Organization**: details panel (with Edit and Delete), contacts table, deals table, "New contact" and "New deal" pre-filled with this organization.
- `R-REC-02` **Contact**: details panel, organization link, their deals, timeline with "Log activity".
- `R-REC-03` **Deal**: details panel with stage, value, probability, expected revenue, close date (late flag), organization and contact links; timeline with "Log activity".
- `R-REC-04` **Timeline**: newest first; each entry shows type icon, description, date, the other linked record, follow-up date and done state (which can be ticked from the timeline); edit and delete on note/call/email entries; stage changes shown as a compact read-only line with the two stage colors.

### Forms
- `R-FORM-01` Open in a dialog. Required fields marked; errors shown under the field in plain words.
- `R-FORM-02` Deal form: choosing an organization narrows the contact list to people at that organization and clears a contact who doesn't work there.
- `R-FORM-03` Deal form: changing stage fills in the usual probability; a probability typed afterwards is kept (C8). Value entered in dollars.
- `R-FORM-04` Activity form: type (Note, Call, Email), description, when it happened (defaults to now), optional follow-up date; contact and/or deal pre-filled from where it was opened. When opened from a deal, the contact picker lists that deal's organization's contacts first (C11).
- `R-FORM-05` Contact form: changing organization warns which deals will lose this contact as main contact before saving (C6).

### Delete confirmation
`R-DEL-01` Deleting always asks first. A dialog names the record and lists what will happen to linked records, using `delete-impact`. For an organization that can't be deleted, the dialog says why and lists its contacts and deals as links, with no Delete button.

### Pipeline
As in `d-pipeline.png`:
- `R-PIPE-01` **Header**: "Pipeline", then small tiles for open value, expected revenue and late deals (count in Raspberry), a search box that narrows the board, and "New deal".
- `R-PIPE-02` **Columns**: six, New → Lost, sitting straight on the page with no column background. Won and Lost are a little narrower. Each column head shows a dot in the stage color, the stage name, the deal count, the total value (large, JetBrains Mono) and, for open stages, the expected revenue and a thin bar in the stage color showing its value against the largest open stage. Won and Lost say "Closed in the last 30 days" instead; older closed deals are only in the Deals table.
- `R-PIPE-03` **Cards**: white, rounded, soft shadow. Value first (large, JetBrains Mono), then deal name, organization, and a footer with the main contact's initials (pale blue circle, Cerulean letters) and "Close 18 Dec". Late deals swap the date for a Raspberry "Late · 30 Nov" badge. Won and Lost cards are compact: value, name, organization, "Closed 1 Dec".
- `R-PIPE-04` **Dragging**: the dragged card tilts slightly with a deeper shadow; the drop spot shows as a dashed outline.
- `R-PIPE-05` Drag between columns or within a column (dnd-kit sortable). Each column shows its first 5 cards, with an "N more" line that shows up to 50 more at a time and "Show fewer" to go back (C9). A card dragged into a column never pushes another card out of view. The card stays where it's dropped. The move is applied to the cache straight away (totals update at once) and sent to `POST /deals/{id}/move`; if the server refuses, the card goes back and a message explains why.
- `R-PIPE-06` An "Add deal" button at the top of each column opens the new deal form with that stage set.
- `R-PIPE-07` Clicking a card opens the deal page.
- `R-PIPE-08` Keyboard dragging with dnd-kit: Space picks a card up, arrow keys move it (Left and Right jump columns), Space drops it, Enter opens the deal. Moves are announced for screen readers.

---

## 5. Sample data

`R-SEED-01` Generated by `backend/accountable/seed.py` with a fixed random seed (same data every reset) and dates relative to today:
- `R-SEED-02` ~40 organizations across industries such as software, manufacturing, healthcare, retail, logistics, finance and education, with believable names and websites.
- `R-SEED-03` ~200 contacts at every status, each at an organization.
- `R-SEED-04` ~120 deals at every stage: Won and Lost spread over the past 12 months (so the charts have shape), several Won/Lost in the last 30 days (so those columns aren't empty), open deals closing over the next months, and a handful running late.
- `R-SEED-05` ~400 activities across contacts and deals, including stage-change history consistent with each deal's stage, and follow-ups both overdue and due in the next two weeks.

`R-SEED-06` The backend seeds the database on start-up when the file doesn't exist. `npm run seed` deletes and rebuilds it.

---

## 6. Commands and layout

`R-CMD-01` Repo layout. Code is grouped by business area, not by technical layer, so each feature lives in one place and later areas (such as ERP) sit alongside CRM without moving it. A file is split into a folder only when it grows too big.

```
package.json            npm scripts, workspaces: ["frontend"]
pyproject.toml, uv.lock
scripts/
  test.mjs, check.mjs   behind `npm test` and `npm run check`
  steps.mjs             the commands they run
  run-steps.mjs         runs them all, prints a summary, saves the output
backend/accountable/
  main.py               app, mounts area routers under /api, seeds on first start
  config.py             settings (database path, time zone) and today()/now()
  db.py                 engine, metadata, transaction helper, shared list helper (search, sort, page)
  crm/
    __init__.py         the one CRM router (R-API-18)
    tables.py           the four tables
    stages.py           stage list, usual probabilities, open/closed
    organizations.py    models, queries and routes for each area
    contacts.py
    deals.py            includes stage change and positions
    activities.py
    pipeline.py         board and move
    dashboard.py
  seed.py
backend/tests/          pytest
frontend/src/
  main.tsx, App.tsx     entry and routes
  styles/               brand tokens and global styles
  lib/                  fetch wrapper, money and date formatting, query keys
  ui/                   shared components: layout, sidebar, panel, button, badge, dialog, delete confirmation, data table
  features/
    organizations/ contacts/ deals/ activities/ pipeline/ dashboard/
                        each holds its pages, forms, API hooks and types, and tests
e2e/                    Playwright Test
docs/
  spec.md               this file: the product as it stands
  changes/<branch>/     intent.md and plan.md for each change
```

- `R-CMD-02` `npm run dev` — runs `uv run uvicorn` (port 8000) and Vite (port 5173) together via `concurrently`; open http://localhost:5173.
- `R-CMD-03` `npm test` — pytest, then Vitest, then Playwright; runs every suite even when one fails, prints a summary per suite, fails a unit test suite below 80% coverage, saves the output to `test-results/last-run.txt` and exits with 1 if any test failed.
- `R-CMD-04` `npm run seed` — resets the database to the sample data.
- `R-CMD-05` `npm run check` — gitleaks (git history and the files on disk, allowing the git-ignored `.env`), Prettier, ESLint (recommended TypeScript, React Hooks and accessibility rules), tsc, ruff format, ruff check and ty, then the three test suites. ESLint's `complexity` rule and ruff's `C901` hold each function to a cyclomatic complexity of 15. Runs every step even when one fails, prints a summary, saves the output to `test-results/last-check.txt` and exits with 1 if any step failed.
- `R-CMD-06` `npm run check:quick` — the same, without the end-to-end tests.
- `R-CMD-07` `npm run format` — fixes the formatting with Prettier and ruff format.

---

## 7. Testing

- `R-TEST-01` **Backend (pytest)**: every business rule above — stage-change probability, close date, furthest stage and timeline entry; each delete rule; main contact must belong to the deal's organization; search, sort and paging; pipeline 30-day window and totals; dashboard figures against a known data set; move ordering and renumbering.
- `R-TEST-02` **Frontend (Vitest)**: money and date formatting, late-deal logic, form validation, the deal form's organization/contact narrowing and stage/probability behaviour.
- `R-TEST-03` **End to end (Playwright, installed Chrome)**: starts its own backend and frontend on test ports (8100, 5180, 5181) with a test database, and covers every section as a salesperson uses it — create/search/sort/edit/delete on each table, delete rules and the blocked organization delete, status filter, record pages, dragging a card between and within columns and checking it after refresh, totals updating, Won/Lost close dates, logging activities and follow-ups, dashboard reflecting a won deal and a new follow-up, no outside network requests, layout at 1280px and 1024px, and no console errors on any page.
- `R-TEST-04` **Performance check**: a test fixture fills the test database with ~5,000 contacts and ~2,000 deals; with that data, against a production build, table search and sort respond in under 300 ms and the pipeline loads and drags without visible lag.
- `R-TEST-05` **Manual pass**: before a change is called done, someone uses what it touches in a real browser the way a salesperson would, checks each screen by eye, and sees no errors in the console. Passing tests is necessary, but it isn't enough.
