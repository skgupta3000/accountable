// Runs a list of commands one after another, even if one fails, so a single run shows every
// failure. Prints a summary and exits with 1 if any step failed, including one that crashed or
// couldn't start.
//
// Everything printed is also saved to a log file. It's written at the end, because Playwright
// empties test-results/ when it starts.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/**
 * @param {{ title: string, steps: { name: string, command: string, hint?: string }[], log: string }} run
 */
export async function runSteps({ title, steps, log }) {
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

  say(`${title}, started ${new Date().toLocaleString()}`);
  const results = [];
  for (const { name, command, hint } of steps) {
    say(`\n=== ${name} ===\n`);
    const started = Date.now();
    const passed = await run(command);
    if (!passed && hint) say(`\n${hint}`);
    results.push({ name, passed, seconds: Math.round((Date.now() - started) / 1000) });
  }

  say("\n=== Summary ===\n");
  for (const { name, passed, seconds } of results) {
    say(`${passed ? "passed" : "FAILED"}  ${name} (${seconds}s)`);
  }
  const failed = results.filter((r) => !r.passed);
  if (failed.length) say(`\n${failed.length} of ${results.length} steps failed.`);
  else say(`\nAll ${results.length} steps passed.`);
  say(`Exit code: ${failed.length ? 1 : 0}`);

  mkdirSync(dirname(log), { recursive: true });
  // eslint-disable-next-line no-control-regex
  writeFileSync(log, lines.join("").replace(/\x1b\[[0-9;]*m/g, ""));
  console.log(`Output saved to ${log}`);
  process.exit(failed.length ? 1 : 0);
}
