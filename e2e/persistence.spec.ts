import { spawn } from "node:child_process";
import type { Deal, ListResponse } from "../frontend/src/lib/types";
import { API, expect, firstColumn, search, test } from "./fixtures";

test("changes survive a reload and a backend restart", async ({ page, request }) => {
  await page.goto("/organizations");
  await page.getByRole("button", { name: "New organization" }).click();
  const form = page.getByRole("dialog", { name: "New organization" });
  await form.getByLabel(/^Name/).fill("Jacana Jets");
  await form.getByRole("button", { name: "Add organization" }).click();
  await page.reload();
  await search(page, "Search organizations", "jacana");
  expect(await firstColumn(page, "Organizations")).toEqual(["Jacana Jets"]);

  // A second backend started fresh on the same database file sees the change.
  const restarted = spawn("uv run uvicorn accountable.main:app --port 8101", {
    shell: true,
    env: { ...process.env, ACCOUNTABLE_DB: "backend/data/e2e-test.db" },
  });
  try {
    await expect
      .poll(
        async () =>
          (await request.get("http://127.0.0.1:8101/api/organizations?q=jacana").catch(() => null))?.ok() ?? false,
        { timeout: 30_000 },
      )
      .toBe(true);
    const found = await (await request.get("http://127.0.0.1:8101/api/organizations?q=jacana")).json();
    expect(found.items.map((o: { name: string }) => o.name)).toEqual(["Jacana Jets"]);
  } finally {
    if (process.platform === "win32") spawn("taskkill", ["/pid", String(restarted.pid), "/t", "/f"]);
    else restarted.kill();
  }
  expect(API).toContain("8100");
});

test("a table's search, sort and filter survive a reload", async ({ page }) => {
  await page.goto("/contacts");
  await page.getByRole("tab", { name: "Customers" }).click();
  await page.getByRole("button", { name: "Organization" }).click();
  await page.getByRole("button", { name: "Organization" }).click();
  await search(page, "Search contacts", "a");
  const before = await firstColumn(page, "Contacts");
  const url = page.url();
  await page.reload();
  expect(page.url()).toBe(url);
  await expect(page.getByRole("tab", { name: "Customers" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByPlaceholder("Search contacts")).toHaveValue("a");
  await expect(page.getByRole("columnheader", { name: "Organization" })).toHaveAttribute("aria-sort", "descending");
  expect(await firstColumn(page, "Contacts")).toEqual(before);
});

test("the seed command brings back the sample data", async ({ page, api }) => {
  const deals = await api.get<ListResponse<Deal>>("/deals?page_size=1");
  const first = deals.items[0];
  await api.post("/organizations", { name: "Temporary Co" });
  const r = await page.request.delete(`${API}/deals/${first.id}`);
  expect(r.status()).toBe(204);

  const seeded = await new Promise<number>((resolve) => {
    const child = spawn("npm run seed", {
      shell: true,
      env: { ...process.env, ACCOUNTABLE_DB: "backend/data/e2e-test.db" },
    });
    child.on("exit", (code) => resolve(code ?? 1));
  });
  expect(seeded).toBe(0);

  await page.goto(`/deals/${first.id}`);
  await expect(page.getByRole("heading", { name: first.name })).toBeVisible();
  await page.goto("/organizations?q=Temporary");
  await expect(page.getByText("No organizations match your search.")).toBeVisible();
  expect((await api.get<ListResponse<Deal>>("/deals?page_size=1")).total).toBe(120);
});
