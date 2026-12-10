import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// C9 / SC5: with full-size data (400 organizations, 5,000 contacts, 2,000 deals) the app stays quick.
// They run against the production build (see playwright.config.ts).
test.describe.configure({ timeout: 120_000 });
test.use({ baseURL: "http://localhost:5181" });

/** Milliseconds from running `action` until `done` holds. */
async function timeIt(action: () => Promise<unknown>, done: () => Promise<unknown>) {
  const start = Date.now();
  await action();
  await done();
  return Date.now() - start;
}

type WithLongTasks = Window & { __long: number[] };

/** Collects main-thread tasks longer than 50 ms (what a person feels as a stutter). */
async function watchLongTasks(page: Page) {
  await page.evaluate(() => {
    const long: number[] = [];
    (window as unknown as WithLongTasks).__long = long;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) long.push(Math.round(e.duration));
    }).observe({ type: "longtask" });
  });
  return () => page.evaluate(() => (window as unknown as WithLongTasks).__long);
}

test("tables search and sort in under 300 ms", { tag: "@full" }, async ({ page }) => {
  for (const [path, placeholder, term, sortBy] of [
    ["/contacts", "Search contacts", "smith", "Organization"],
    ["/deals", "Search deals", "renewal", "Value"],
    ["/organizations", "Search organizations", "health", "Industry"],
  ] as const) {
    await page.goto(path);
    const region = page.getByRole("region", {
      name: path === "/contacts" ? "Contacts" : path === "/deals" ? "Deals" : "Organizations",
    });
    await expect(region.locator("tbody tr").first()).toBeVisible();

    // Search: from the debounced request going out to the rows on screen.
    // (The 250 ms pause after typing is on purpose, so it isn't counted.)
    const request = page.waitForRequest((r) => r.url().includes(`q=${term}`));
    await page.getByPlaceholder(placeholder).fill(term);
    await request;
    const searchMs = await timeIt(
      async () => {},
      () => expect(region).not.toHaveAttribute("aria-busy", "true"),
    );
    // Sort: from the click to the re-sorted rows on screen.
    const sortMs = await timeIt(
      () => region.getByRole("button", { name: sortBy }).click(),
      () =>
        expect(region.getByRole("columnheader", { name: sortBy }))
          .toHaveAttribute("aria-sort", "ascending")
          .then(() => expect(region).not.toHaveAttribute("aria-busy", "true")),
    );
    console.log(`${path}: search ${searchMs} ms, sort ${sortMs} ms`);
    expect(searchMs).toBeLessThan(300);
    expect(sortMs).toBeLessThan(300);
  }
});

test("the pipeline loads quickly and a drag has no visible lag", { tag: "@full" }, async ({ page }) => {
  const loadMs = await timeIt(
    () => page.goto("/pipeline"),
    () => expect(page.locator(".card").first()).toBeVisible(),
  );
  console.log(`pipeline load ${loadMs} ms`);
  expect(loadMs).toBeLessThan(2000);

  const longTasks = await watchLongTasks(page);
  const from = page.locator('[data-stage="new"] .card').nth(2);
  const id = await from.getAttribute("data-deal");
  const to = page.locator('[data-stage="proposal"] .card').first();
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  const dragMs = await timeIt(
    async () => {
      for (let i = 1; i <= 30; i++) {
        await page.mouse.move(a.x + a.width / 2 + ((b.x - a.x) * i) / 30, a.y + a.height / 2 + ((b.y - a.y) * i) / 30);
      }
      await page.mouse.up();
    },
    () => expect(page.locator(`[data-stage="proposal"] [data-deal="${id}"]`)).toBeVisible(),
  );
  await page.waitForTimeout(500);
  const long = await longTasks();
  console.log(`drag ${dragMs} ms for 30 moves; long tasks: ${JSON.stringify(long)}`);
  // No single freeze a person would notice (about a tenth of a second).
  expect(Math.max(0, ...long)).toBeLessThan(100);
});
