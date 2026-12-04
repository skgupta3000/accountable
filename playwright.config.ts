import { defineConfig } from "@playwright/test";

// The end-to-end tests run their own backend and frontend on test ports, with a
// database of their own, so running them never touches your data.
const API_PORT = "8100";
const WEB_PORT = "5180";
// The speed checks (performance.spec.ts) use a production build: React's development mode
// is several times slower, and a person running the app day to day is not what they judge.
export const BUILD_PORT = "5181";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1, // one shared test database
  retries: 0,
  timeout: 30_000,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: `uv run uvicorn accountable.main:app --port ${API_PORT}`,
      url: `http://127.0.0.1:${API_PORT}/api/hello`,
      env: {
        ACCOUNTABLE_DB: "backend/data/e2e-test.db",
        ACCOUNTABLE_TEST_MODE: "1",
      },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      // --bypass-lock: the tests run even while `npm run dev` is open (on other ports).
      command: `npm run dev --workspace frontend -- --bypass-lock`,
      url: `http://localhost:${WEB_PORT}`,
      env: { API_PORT, WEB_PORT },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `npm run build --workspace frontend && npm exec --workspace frontend -- vite preview --port ${BUILD_PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${BUILD_PORT}`,
      env: { API_PORT },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
