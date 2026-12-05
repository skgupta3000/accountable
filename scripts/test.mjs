// `npm test`: runs every test suite (pytest, Vitest, Playwright), even if one fails, so a
// single run shows all the failures. Prints a summary and exits with 1 if any suite failed,
// including one that crashed or couldn't start. Extra arguments are ignored.
//
// Everything printed is also saved to test-results/last-run.txt. It's written at the end,
// because Playwright empties test-results/ when it starts.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const LOG = "test-results/last-run.txt";
const suites = [
  ["Backend unit tests (pytest)", "uv run pytest"],
  ["Frontend unit tests (Vitest)", "npm run test --workspace frontend"],
  ["End-to-end tests (Playwright)", "npx playwright test"],
];

const lines = [];
const print = (text, stream = process.stdout) => {
  stream.write(text);
  lines.push(text);
};
const say = (text) => print(text + "\n");

/** Runs a command, showing its output and keeping a copy. Resolves to true if it passed. */
function run(command) {
  return new Promise((resolve) => {
    // Keep colors on screen even though the output goes through a pipe.
    const env = process.stdout.isTTY ? { ...process.env, FORCE_COLOR: "1" } : process.env;
    const child = spawn(command, { shell: true, env, stdio: ["inherit", "pipe", "pipe"] });
    child.stdout.on("data", (chunk) => print(chunk.toString()));
    child.stderr.on("data", (chunk) => print(chunk.toString(), process.stderr));
    child.on("error", (error) => {
      say(`Couldn't run "${command}": ${error.message}`);
      resolve(false);
    });
    child.on("close", (code) => resolve(code === 0));
  });
}

say(`npm test, started ${new Date().toLocaleString()}`);
const results = [];
for (const [name, command] of suites) {
  say(`\n=== ${name} ===\n`);
  const started = Date.now();
  const passed = await run(command);
  results.push({ name, passed, seconds: Math.round((Date.now() - started) / 1000) });
}

say("\n=== Summary ===\n");
for (const { name, passed, seconds } of results) {
  say(`${passed ? "passed" : "FAILED"}  ${name} (${seconds}s)`);
}
const failed = results.filter((r) => !r.passed);
if (failed.length) say(`\n${failed.length} of ${results.length} suites failed.`);
else say("\nAll test suites passed.");
say(`Exit code: ${failed.length ? 1 : 0}`);

mkdirSync("test-results", { recursive: true });
// eslint-disable-next-line no-control-regex
writeFileSync(LOG, lines.join("").replace(/\x1b\[[0-9;]*m/g, ""));
console.log(`Output saved to ${LOG}`);
process.exit(failed.length ? 1 : 0);
