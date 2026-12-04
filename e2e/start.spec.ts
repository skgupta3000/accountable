import { expect, test } from "./fixtures";

const SECTIONS = [
  { link: "Dashboard", path: "/", heading: "Dashboard" },
  { link: "Organizations", path: "/organizations", heading: "Organizations" },
  { link: "Contacts", path: "/contacts", heading: "Contacts" },
  { link: "Deals", path: "/deals", heading: "Deals" },
  { link: "Pipeline", path: "/pipeline", heading: "Pipeline" },
];

test("opens on the dashboard with the sample data, and every section has data", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
  await expect(page.getByTestId("kpi-open").locator(".value")).not.toHaveText("$0");
  await expect(page.getByRole("list", { name: "Recent activity" }).locator("li").first()).toBeVisible();

  const sidebar = page.getByRole("navigation", { name: "Sections" });
  await expect(page.getByRole("link", { name: "Accountable home" })).toBeVisible();
  for (const s of SECTIONS) {
    await sidebar.getByRole("link", { name: s.link }).click();
    await expect(page).toHaveURL(s.path);
    await expect(page.getByRole("heading", { name: s.heading, level: 1 })).toBeVisible();
    await expect(sidebar.getByRole("link", { name: s.link })).toHaveAttribute("aria-current", "page");
    if (s.path === "/pipeline") {
      await expect(page.locator(".card").first()).toBeVisible();
    } else if (s.path !== "/") {
      await expect(page.locator("tbody tr").first()).toBeVisible();
      await expect(page.getByText(/^Showing 1–\d+ of \d+/)).toBeVisible();
      // The page's main action sits in the header, top right.
      await expect(page.locator(".page-header .actions").getByRole("button", { name: /^New / })).toBeVisible();
    }
  }
});

test("record pages from the sample data open from their tables", async ({ page }) => {
  for (const s of SECTIONS.slice(1, 4)) {
    await page.goto(s.path);
    await page.locator("tbody tr").first().locator("td").first().click();
    await expect(page).toHaveURL(new RegExp(`${s.path}/[0-9]+$`));
    await expect(page.locator(".crumb").getByRole("link", { name: s.heading })).toBeVisible();
  }
});
