// `npm test`: runs every test suite (pytest, Vitest, Playwright), even if one fails, then prints
// a summary and exits with 1 if any failed. The unit tests fail below 80% coverage.
// Extra arguments are ignored. The output is saved to test-results/last-run.txt.
import { runSteps } from "./run-steps.mjs";
import { endToEndTests, unitTests } from "./steps.mjs";

await runSteps({ title: "npm test", steps: [...unitTests, ...endToEndTests], log: "test-results/last-run.txt" });
