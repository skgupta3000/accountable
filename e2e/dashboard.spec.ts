import type { Page } from "@playwright/test";
import type { Dashboard } from "../frontend/src/features/dashboard/api";
import { expect, test, today } from "./fixtures";

const money = (cents: number) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const kpi = (page: Page, id: string) => page.getByTestId(`kpi-${id}`).locator(".value");

test("header, tiles, charts and panels are there, with figures matching the API", async ({ page, api }) => {
  const data = await api.get<Dashboard>("/dashboard");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
  await expect(page.locator(".greeting")).toHaveText(/^Good (morning|afternoon|evening)\.$/);
  await expect(page.getByText(/Here is how sales are going, as of \w+day \d+ \w+ \d{4}\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "New deal" })).toBeVisible();

  await expect(kpi(page, "won")).toHaveText(money(data.kpis.won_this_month));
  await expect(page.getByTestId("kpi-won")).toContainText(money(data.kpis.won_last_month));
  await expect(kpi(page, "open")).toHaveText(money(data.kpis.open_value));
  await expect(page.getByTestId("kpi-open")).toContainText(`${data.kpis.open_count} open deals`);
  await expect(kpi(page, "expected")).toHaveText(money(data.kpis.expected));
  await expect(kpi(page, "late")).toHaveText(String(data.kpis.late_count));
  if (data.kpis.late_count > 0) await expect(page.getByTestId("kpi-late").getByText("Needs attention")).toBeVisible();

  // Line chart: 12 points, last marked as to date; its table has the same figures.
  const line = page.getByRole("figure", { name: "Revenue won per month" });
  await expect(line.locator(".recharts-area-dots circle, .recharts-dot")).toHaveCount(12);
  await expect(line.getByText("Dec*").or(line.getByText(/\w{3}\*/))).toBeVisible();
  const revenueRows = line.locator("tbody tr td:nth-child(2)");
  await expect(revenueRows).toHaveText(data.monthly.map((m: { won_value: number }) => money(m.won_value)));

  const bars = page.getByRole("figure", { name: "Deals won per month" });
  await expect(bars.locator(".recharts-bar-rectangle")).toHaveCount(12);
  await expect(bars.locator("tbody tr td:nth-child(2)")).toHaveText(
    data.monthly.map((m: { won_count: number }) => String(m.won_count)),
  );

  const funnel = page.getByRole("region", { name: "Sales funnel" });
  await expect(funnel.locator(".funnel-row")).toHaveCount(5);
  for (const s of data.funnel.stages) {
    await expect(funnel.locator(`[data-stage="${s.stage}"]`)).toContainText(`${s.count} deal`);
  }
  await expect(funnel).toContainText(
    `${Math.round(data.funnel.won_share * 100)}% of the value that entered the funnel was won.`,
  );

  const open = page.getByRole("region", { name: "Open pipeline" });
  await expect(open.locator(".segments > div")).toHaveCount(
    data.pipeline.stages.filter((s: { value: number }) => s.value > 0).length,
  );
  await expect(open.locator("tbody tr")).toHaveCount(4);
  await expect(open.locator("tbody tr").first()).toContainText(money(data.pipeline.stages[0].value));

  // The first six, as in mockup D, then a button for the rest.
  const recent = page.getByRole("list", { name: "Recent activity" }).locator("li");
  await expect(recent).toHaveCount(Math.min(6, data.recent_activity.length));
  if (data.recent_activity.length > 6) {
    await page.getByRole("button", { name: `Show ${data.recent_activity.length - 6} more` }).click();
    await expect(recent).toHaveCount(data.recent_activity.length);
  }
  await expect(page.getByRole("list", { name: "Recent activity" }).locator("li").first()).toContainText(
    data.recent_activity[0].description,
  );
});

test("winning a deal changes the dashboard", async ({ page, api }) => {
  const org = await api.org("Redshank Retail");
  const deal = await api.deal(org, "Redshank tills", { value: 777_700, stage: "negotiation" });
  const before = await api.get<Dashboard>("/dashboard");
  await page.goto("/");
  await expect(kpi(page, "won")).toHaveText(money(before.kpis.won_this_month));

  await page.goto(`/deals/${deal.id}`);
  await page.getByRole("button", { name: "Edit" }).click();
  const form = page.getByRole("dialog", { name: "Edit deal" });
  await form.getByLabel("Stage").selectOption("won");
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(form).toBeHidden();
  await page.getByRole("link", { name: "Dashboard" }).click();

  await expect(kpi(page, "won")).toHaveText(money(before.kpis.won_this_month + 777_700));
  await expect(kpi(page, "open")).toHaveText(money(before.kpis.open_value - 777_700));
  const bars = page.getByRole("figure", { name: "Deals won per month" });
  await expect(bars.locator("tbody tr td:nth-child(2)").last()).toHaveText(
    String(before.monthly.at(-1)!.won_count + 1),
  );
  await expect(page.getByRole("list", { name: "Recent activity" }).locator("li").first()).toContainText(
    "Moved from Negotiation to Won",
  );
});

test("follow-ups: overdue first, new ones appear, done ones go", async ({ page, api }) => {
  const org = await api.org("Sanderling Software");
  const sam = await api.contact(org, "Sam Sanderling");
  await page.goto(`/contacts/${sam.id}`);
  await page.getByRole("button", { name: "Log activity" }).click();
  const form = page.getByRole("dialog", { name: "Log activity" });
  await form.getByRole("textbox", { name: /Description/ }).fill("Send Sam the contract");
  await form.getByLabel(/Follow-up date/).fill(today(3));
  await form.getByRole("button", { name: "Log activity" }).click();
  await expect(form).toBeHidden();
  await api.activity({ contact_id: sam.id, description: "Chase Sam's signature", follow_up_date: today(-1) });

  await page.getByRole("link", { name: "Dashboard" }).click();
  const list = page.getByRole("list", { name: "Follow-ups" });
  const items = list.locator("li");
  await expect(items.first()).toBeVisible();
  const showAll = page.getByRole("button", { name: /^Show \d+ more follow-ups?$/ });
  if (await showAll.isVisible()) await showAll.click();
  await expect(items.filter({ hasText: "Send Sam the contract" })).toBeVisible();
  const texts = await items.allInnerTexts();
  const lastOverdue = texts.map((t) => t.includes("Overdue")).lastIndexOf(true);
  const firstUpcoming = texts.findIndex((t) => !t.includes("Overdue"));
  expect(lastOverdue).toBeLessThan(firstUpcoming);
  const overdue = items.filter({ hasText: "Chase Sam's signature" });
  await expect(overdue).toContainText("Overdue");
  await expect(overdue.locator(".due.over")).toBeVisible();
  const upcoming = items.filter({ hasText: "Send Sam the contract" });
  await expect(upcoming).toBeVisible();
  await expect(upcoming.getByRole("link", { name: "Sam Sanderling" })).toHaveAttribute("href", `/contacts/${sam.id}`);

  await page.getByRole("checkbox", { name: "Follow-up done: Send Sam the contract" }).check();
  await expect(items.filter({ hasText: "Send Sam the contract" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("list", { name: "Follow-ups" }).getByText("Send Sam the contract")).toHaveCount(0);
});

test("recent activity shows the latest entries, newest first, with links", async ({ page, api }) => {
  const org = await api.org("Turnstone Travel");
  const deal = await api.deal(org, "Turnstone booking site");
  await api.activity({
    deal_id: deal.id,
    type: "email",
    description: "Older Turnstone email",
    occurred_at: new Date(Date.now() - 60_000).toISOString(),
  });
  await api.activity({ deal_id: deal.id, type: "call", description: "Newest Turnstone call" });
  await page.goto("/");
  const items = page.getByRole("list", { name: "Recent activity" }).locator("li");
  await expect(items.nth(0)).toContainText("Newest Turnstone call");
  await expect(items.nth(1)).toContainText("Older Turnstone email");
  await expect(items.nth(0).locator(".type-icon.call")).toBeVisible();
  await items.nth(0).getByRole("link", { name: "Turnstone booking site" }).click();
  await expect(page).toHaveURL(`/deals/${deal.id}`);
});
