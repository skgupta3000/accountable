// Runs the three test suites in turn (pytest, Vitest, Playwright) and stops
// at the first one that fails. Extra arguments are ignored.
import { spawnSync } from "node:child_process";

const suites = [
  ["Backend (pytest)", "uv run pytest"],
  ["Frontend (Vitest)", "npm run test --workspace frontend"],
  ["End to end (Playwright)", "npx playwright test"],
];

for (const [name, command] of suites) {
  console.log(`\n=== ${name} ===\n`);
  const result = spawnSync(command, { stdio: "inherit", shell: true });
  if (result.status !== 0) {
    console.error(`\n${name} failed.`);
    process.exit(result.status ?? 1);
  }
}
console.log("\nAll test suites passed.");
