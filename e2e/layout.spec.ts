import type { Deal, ListResponse } from "../frontend/src/lib/types";
import { expect, test } from "./fixtures";

const PAGES = ["/", "/organizations", "/contacts", "/deals", "/pipeline"];

for (const width of [1280, 1024]) {
  test(`at ${width}px wide every page works without the page scrolling sideways`, async ({ page, api }) => {
    await page.setViewportSize({ width, height: 800 });
    const deal = (await api.get<ListResponse<Deal>>("/deals?page_size=1")).items[0];
    for (const path of [
      ...PAGES,
      `/deals/${deal.id}`,
      `/contacts/${deal.contact_id ?? 1}`,
      `/organizations/${deal.organization_id}`,
    ]) {
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${path} scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(0);
      // Nothing is cut off by a box too small for it (a CSS clash once squashed the record pages).
      const clipped = await page.evaluate(() =>
        [...document.querySelectorAll("main *")]
          .filter((e) => {
            const style = getComputedStyle(e);
            if (e.closest(".visually-hidden") || style.position === "absolute") return false;
            return (style.overflowY === "hidden" || style.overflow === "hidden") && e.scrollHeight > e.clientHeight + 2;
          })
          .map((e) => `${e.tagName.toLowerCase()}.${e.className}`),
      );
      expect(clipped, `${path} has clipped content`).toEqual([]);
      // The sidebar and the page's main action are still reachable.
      await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();
      const action = page
        .getByRole("button", { name: "New deal" })
        .or(page.getByRole("button", { name: /^(New|Edit)/ }))
        .first();
      await expect(action).toBeInViewport();
    }
    // A form still fits.
    await page.goto("/deals");
    await page.getByRole("button", { name: "New deal" }).click();
    await expect(
      page.getByRole("dialog", { name: "New deal" }).getByRole("button", { name: "Add deal" }),
    ).toBeInViewport();
  });
}
