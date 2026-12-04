// `npm test`: runs every test suite (pytest, Vitest, Playwright), even if one fails, so a
// single run shows all the failures. Prints a summary and exits with 1 if any suite failed,
// including one that crashed or couldn't start. Extra arguments are ignored.
import { spawnSync } from "node:child_process";

const suites = [
  ["Backend unit tests (pytest)", "uv run pytest"],
  ["Frontend unit tests (Vitest)", "npm run test --workspace frontend"],
  ["End-to-end tests (Playwright)", "npx playwright test"],
];

const results = [];
for (const [name, command] of suites) {
  console.log(`\n=== ${name} ===\n`);
  const started = Date.now();
  const run = spawnSync(command, { stdio: "inherit", shell: true });
  const passed = !run.error && run.status === 0;
  if (run.error) console.error(`Couldn't run "${command}": ${run.error.message}`);
  results.push({ name, passed, seconds: Math.round((Date.now() - started) / 1000) });
}

console.log("\n=== Summary ===\n");
for (const { name, passed, seconds } of results) {
  console.log(`${passed ? "passed" : "FAILED"}  ${name} (${seconds}s)`);
}
const failed = results.filter((r) => !r.passed);
if (failed.length) {
  console.error(`\n${failed.length} of ${results.length} suites failed.`);
  process.exit(1);
}
console.log("\nAll test suites passed.");
