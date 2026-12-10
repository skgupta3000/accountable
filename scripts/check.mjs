// `npm run check`: secrets, formatting, lint, complexity and types, then every test suite.
// Runs them all even if one fails, then prints a summary and exits with 1 if any failed.
// `npm run check:quick` (--quick) leaves out the end-to-end tests, which take most of the time.
// The output is saved to test-results/last-check.txt.
import { runSteps } from "./run-steps.mjs";
import { codeChecks, endToEndTests, unitTests } from "./steps.mjs";

const quick = process.argv.includes("--quick");

await runSteps({
  title: quick ? "npm run check:quick" : "npm run check",
  steps: [...codeChecks, ...unitTests, ...(quick ? [] : endToEndTests)],
  log: "test-results/last-check.txt",
});
