// The commands behind npm test and npm run check, kept in one place so both run them the same way.

// Each suite fails below 80% coverage, set in pyproject.toml and frontend/vite.config.ts.
export const unitTests = [
  { name: "Backend unit tests (pytest)", command: "uv run pytest --cov" },
  { name: "Frontend unit tests (Vitest)", command: "npm run test --workspace frontend -- --coverage" },
];

export const endToEndTests = [{ name: "End-to-end tests (Playwright)", command: "npx playwright test" }];

const installGitleaks =
  "Is gitleaks installed? Mac: brew install gitleaks. Windows: winget install -e --id Gitleaks.Gitleaks";

// ESLint and ruff check also hold each function to a cyclomatic complexity of 15.
export const codeChecks = [
  {
    name: "Secrets in git history, every branch (gitleaks)",
    command: "gitleaks git --redact --no-banner --verbose",
    hint: installGitleaks,
  },
  {
    name: "Secrets in the files on disk (gitleaks)",
    command: "gitleaks dir --redact --no-banner --verbose",
    hint: installGitleaks,
  },
  { name: "Frontend formatting (Prettier)", command: "prettier --check ." },
  { name: "Frontend lint (ESLint)", command: "eslint --max-warnings=0 ." },
  { name: "Frontend types (tsc)", command: "tsc -p frontend && tsc -p ." },
  { name: "Backend formatting (ruff format)", command: "uv run ruff format --check" },
  { name: "Backend lint (ruff check)", command: "uv run ruff check" },
  { name: "Backend types (ty)", command: "uv run ty check" },
];
