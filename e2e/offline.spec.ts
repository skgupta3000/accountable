import type { Deal, ListResponse } from "../frontend/src/lib/types";
import { expect, test } from "./fixtures";

// C2: the app needs nothing from the internet. Anything not on this computer is blocked.
test("every page loads with outside requests blocked, using the three brand fonts", async ({ page, api }) => {
  const blocked: string[] = [];
  await page.route(/^https?:\/\/(?!(localhost|127\.0\.0\.1)[:/])/, (route) => {
    blocked.push(route.request().url());
    return route.abort();
  });
  const deal = (await api.get<ListResponse<Deal>>("/deals?page_size=1")).items[0];
  const pages = [
    "/",
    "/organizations",
    "/contacts",
    "/deals",
    "/pipeline",
    `/deals/${deal.id}`,
    `/organizations/${deal.organization_id}`,
  ];
  for (const path of pages) {
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
    await page.waitForLoadState("networkidle");
  }
  expect(blocked).toEqual([]);

  await page.goto("/");
  // A font only loads once something uses it: wait for the figures (JetBrains Mono) and the
  // greeting (Instrument Serif) to be on screen before checking.
  await expect(page.locator(".kpi .value").first()).toBeVisible();
  await expect(page.locator(".greeting")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const loaded = await page.evaluate(() =>
    [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/["']/g, "")),
  );
  for (const family of ["Instrument Sans", "Instrument Serif", "JetBrains Mono"]) expect(loaded).toContain(family);
  const used = await page.evaluate(() => ({
    body: getComputedStyle(document.body).fontFamily,
    greeting: getComputedStyle(document.querySelector(".greeting")!).fontFamily,
    figure: getComputedStyle(document.querySelector(".kpi .value")!).fontFamily,
  }));
  expect(used.body).toMatch(/^"?Instrument Sans/);
  expect(used.greeting).toMatch(/^"?Instrument Serif/);
  expect(used.figure).toMatch(/^"?JetBrains Mono/);
});
