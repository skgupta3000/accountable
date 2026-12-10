# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/spec.md`: read this first. It describes the whole product as it stands today and is the authority on how it behaves.
- `docs/changes/<branch name>/`: one folder per change, named after its git branch, holding that change's `intent.md` (what it's for) and `plan.md` (how it gets built). Read only the current branch's folder. The other folders are past changes, and `docs/spec.md` already includes everything they did.
- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: the coding standards. Follow them in every change.
- `docs/STATUS.md`: what's done so far

When a change alters what the product does, update `docs/spec.md` in the same change so it keeps describing the whole product.

Update `docs/STATUS.md` when you finish a piece of work

## Checks

Run `npm run check` from the repo root before you call a piece of work done, and fix anything that fails. Don't weaken a rule to make it pass. If a rule doesn't suit the project, ask first.

- It runs gitleaks (secrets), Prettier and ESLint (frontend), ruff format and ruff check (backend), tsc and ty (types), then `npm test`. Each function is held to a cyclomatic complexity of 15, and each unit test suite to 80% coverage.
- `npm run check:quick` runs the same without the end-to-end tests, for quick feedback while you work.
- `npm run format` fixes the formatting.
- Like `npm test`, it runs every step even when one fails, ends with a summary, exits with 1 if anything failed, and saves its output to `test-results/last-check.txt`.

## Testing

`npm test` runs just the test suites.

- It runs every suite, even when one fails: backend unit tests (pytest, `backend/tests/`), frontend unit tests (Vitest, `frontend/src/**/*.test.ts(x)`) and end-to-end tests (Playwright in Chrome, `e2e/`).
- It ends with a summary per suite and exits with 1 if any test failed, so a non-zero exit always means something is broken.
- The output of the latest run is saved to `test-results/last-run.txt` (not committed). Playwright keeps traces of failed end-to-end tests in the same folder.
- The tests use their own database and ports (8100, 5180, 5181), so they never touch your data and can run while `npm run dev` is open. A full run takes about 2 minutes.
- New tests go in those folders so they are picked up automatically.
