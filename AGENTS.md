# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/intent.md`: what we're building
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

Update `docs/STATUS.md` when you finish a piece of work

## Testing

Run `npm test` from the repo root before you call a piece of work done, and fix anything that fails.

- It runs every suite, even when one fails: backend unit tests (pytest, `backend/tests/`), frontend unit tests (Vitest, `frontend/src/**/*.test.ts(x)`) and end-to-end tests (Playwright in Chrome, `e2e/`).
- It ends with a summary per suite and exits with 1 if any test failed, so a non-zero exit always means something is broken.
- The output of the latest run is saved to `test-results/last-run.txt` (not committed). Playwright keeps traces of failed end-to-end tests in the same folder.
- The tests use their own database and ports (8100, 5180, 5181), so they never touch your data and can run while `npm run dev` is open. A full run takes about 2 minutes.
- New tests go in those folders so they are picked up automatically.
