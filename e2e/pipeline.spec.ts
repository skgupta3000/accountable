import type { Locator, Page } from "@playwright/test";
import type { Board } from "../frontend/src/features/pipeline/api";
import type { Deal } from "../frontend/src/lib/types";
import { expect, test, today } from "./fixtures";

const column = (page: Page, label: string) => page.getByRole("region", { name: `${label} column` });
const card = (page: Page, id: number) => page.locator(`[data-deal="${id}"]`);
const names = (col: Locator) => col.locator(".card .n").allInnerTexts();

/** Filters the board and waits until only matching cards are left. */
async function filterBoard(page: Page, text: string) {
  await page.getByPlaceholder("Search deals").fill(text);
  await expect
    .poll(async () => (await page.locator(".card .n").allInnerTexts()).every((n) => n.includes(text)))
    .toBe(true);
}

/**
 * Drags with the mouse in small steps, the way a person would. It waits for the cards to stop
 * sliding after the last drop first, as a person would, so it doesn't grab a card mid-slide.
 */
async function drag(page: Page, from: Locator, to: Locator, where: "top" | "bottom" | "middle" = "middle") {
  await page.waitForFunction(() => document.getAnimations().length === 0);
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  const y = where === "top" ? b.y + 4 : where === "bottom" ? b.y + b.height - 4 : b.y + b.height / 2;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 10, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, y, { steps: 12 });
  await page.waitForTimeout(80);
  await page.mouse.up();
}

test("header figures and six columns with totals match the API", async ({ page, api }) => {
  const data = await api.get<Board>("/pipeline");
  await page.goto("/pipeline");
  await expect(page.getByRole("heading", { name: "Pipeline", level: 1 })).toBeVisible();
  const money = (cents: number) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
  await expect(page.getByTestId("open-value")).toHaveText(money(data.totals.value));
  await expect(page.getByTestId("open-expected")).toHaveText(money(data.totals.expected));
  await expect(page.getByTestId("late-count")).toHaveText(String(data.totals.late));
  const labels = ["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"];
  for (const [i, label] of labels.entries()) {
    const c = data.columns[i];
    const col = column(page, label);
    await expect(col.getByTestId("count")).toHaveText(`${c.count} ${c.count === 1 ? "deal" : "deals"}`);
    await expect(col.getByTestId("value")).toHaveText(money(c.value));
    if (i < 4) await expect(col.getByTestId("expected")).toHaveText(`${money(c.expected)} expected`);
    await expect(col.locator(".card")).toHaveCount(Math.min(c.count, 5));
  }
});

test("a card shows value, name, organization, initials and date; late ones stand out; click opens it", async ({
  page,
  api,
}) => {
  const org = await api.org("Kestrel Kitchens");
  const kim = await api.contact(org, "Kim Kestrel");
  const onTime = await api.deal(org, "Kestrel ovens", {
    value: 4_250_000,
    contact_id: kim.id,
    close_date: "2027-03-14",
  });
  const late = await api.deal(org, "Kestrel fridges", { close_date: today(-2) });
  await page.goto("/pipeline");
  const c = card(page, onTime.id);
  await expect(c.locator(".val")).toHaveText("$42,500");
  await expect(c.locator(".n")).toHaveText("Kestrel ovens");
  await expect(c.locator(".o")).toHaveText("Kestrel Kitchens");
  await expect(c.locator(".av")).toHaveText("KK");
  await expect(c.locator(".dt")).toHaveText("Close 14 Mar ’27");
  await expect(card(page, late.id).getByText(/^Late ·/)).toBeVisible();
  await c.click();
  await expect(page).toHaveURL(`/deals/${onTime.id}`);
  await expect(page.getByRole("heading", { name: "Kestrel ovens" })).toBeVisible();
});

test("dragging to another column changes the stage and probability, at once and for good", async ({ page, api }) => {
  const org = await api.org("Lapwing Logistics");
  const deal = await api.deal(org, "Lapwing lorries", { value: 2_000_000 });
  await page.goto("/pipeline");
  await filterBoard(page, "Lapwing");
  const before = await api.get<Board>("/pipeline");
  const proposalBefore = before.columns[2];

  await drag(page, card(page, deal.id), column(page, "Proposal").locator(".col-body"));
  await expect(column(page, "Proposal").getByTestId("count")).toHaveText(`${proposalBefore.count + 1} deals`);
  await expect(column(page, "Proposal").locator(`[data-deal="${deal.id}"]`)).toBeVisible();
  const money = (cents: number) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
  await expect(page.getByTestId("open-expected")).toHaveText(money(before.totals.expected - 200_000 + 1_000_000));

  await expect.poll(async () => (await api.get<Deal>(`/deals/${deal.id}`)).stage).toBe("proposal");
  await page.goto("/deals?q=Lapwing");
  const row = page.getByRole("row", { name: /Lapwing lorries/ });
  await expect(row).toContainText("Proposal");
  await expect(row).toContainText("50%");
  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByRole("list", { name: "Timeline" })).toContainText("Moved from New to Proposal");
});

test("dropping higher or lower in the same column keeps its place after reload", async ({ page, api }) => {
  const org = await api.org("Merlin Media");
  const ids: number[] = [];
  for (const n of ["C", "B", "A"]) ids.unshift((await api.deal(org, `Merlin ${n}`, { stage: "qualified" })).id);
  await page.goto("/pipeline");
  await filterBoard(page, "Merlin");
  const col = column(page, "Qualified");
  await expect.poll(() => names(col)).toEqual(["Merlin A", "Merlin B", "Merlin C"]);

  await drag(page, card(page, ids[2]), card(page, ids[0]), "top");
  await expect.poll(() => names(col)).toEqual(["Merlin C", "Merlin A", "Merlin B"]);
  await drag(page, card(page, ids[2]), card(page, ids[1]), "bottom");
  await expect.poll(() => names(col)).toEqual(["Merlin A", "Merlin B", "Merlin C"]);
  await drag(page, card(page, ids[0]), card(page, ids[1]), "bottom");
  await expect.poll(() => names(col)).toEqual(["Merlin B", "Merlin A", "Merlin C"]);
  await page.waitForLoadState("networkidle");

  await page.reload();
  await filterBoard(page, "Merlin");
  await expect.poll(() => names(col)).toEqual(["Merlin B", "Merlin A", "Merlin C"]);
});

test("moving to Won dates it today; Won and Lost show only the last 30 days", async ({ page, api }) => {
  const org = await api.org("Nightjar Networks");
  const deal = await api.deal(org, "Nightjar switches", { close_date: "2027-06-01", stage: "negotiation" });
  await api.deal(org, "Nightjar old win", { stage: "won", close_date: today(-45) });
  await api.deal(org, "Nightjar recent loss", { stage: "lost", close_date: today(-5) });
  await page.goto("/pipeline");
  await filterBoard(page, "Nightjar");
  await expect(column(page, "Lost").getByText("Nightjar recent loss")).toBeVisible();
  await expect(page.getByText("Nightjar old win")).toHaveCount(0);

  await drag(page, card(page, deal.id), column(page, "Won").locator(".col-body"));
  const won = column(page, "Won").locator(`[data-deal="${deal.id}"]`);
  await expect(won).toHaveClass(/closed/);
  await expect.poll(async () => (await api.get<Deal>(`/deals/${deal.id}`)).close_date).toBe(today());
  const d = new Date();
  const label = `Closed ${d.getDate()} ${d.toLocaleString("en-GB", { month: "short" })}`;
  await expect(won.locator(".dt")).toHaveText(label);
  expect((await api.get<Deal>(`/deals/${deal.id}`)).probability).toBe(100);
});

test('"Add deal" in a column puts the new deal at the top of that column, at that stage', async ({ page, api }) => {
  await api.org("Osprey Optics");
  await page.goto("/pipeline");
  await column(page, "Negotiation").getByRole("button", { name: "Add deal to Negotiation" }).click();
  const form = page.getByRole("dialog", { name: "New deal" });
  await expect(form.getByLabel("Stage")).toHaveValue("negotiation");
  await expect(form.getByLabel(/Probability/)).toHaveValue("75");
  await form.getByLabel(/^Name/).fill("Osprey lenses");
  await form.getByLabel(/^Organization/).selectOption({ label: "Osprey Optics" });
  await form.getByLabel(/Value/).fill("9000");
  await form.getByRole("button", { name: "Add deal" }).click();
  await expect(form).toBeHidden();
  await expect(column(page, "Negotiation").locator(".card .n").first()).toHaveText("Osprey lenses");
});

test("a card can be moved with the keyboard", async ({ page, api }) => {
  const org = await api.org("Plover Plastics");
  const deal = await api.deal(org, "Plover pellets");
  await page.goto("/pipeline");
  await filterBoard(page, "Plover");
  await card(page, deal.id).focus();
  await page.keyboard.press("Space");
  await expect(page.locator(".card.placeholder")).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("Plover pellets is over Qualified.")).toBeAttached();
  await page.keyboard.press("Space");
  await expect(column(page, "Qualified").locator(`[data-deal="${deal.id}"]`)).toBeVisible();
  await expect.poll(async () => (await api.get<Deal>(`/deals/${deal.id}`)).stage).toBe("qualified");
  // Enter opens it.
  await card(page, deal.id).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`/deals/${deal.id}`);
});

test("a refused move puts the card back and says so", async ({ page, api, allowConsoleErrors }) => {
  allowConsoleErrors(/404/);
  const org = await api.org("Quail Quarries");
  const deal = await api.deal(org, "Quail gravel");
  await page.goto("/pipeline");
  await filterBoard(page, "Quail");
  await page.request.delete(`http://127.0.0.1:8100/api/deals/${deal.id}`);
  await drag(page, card(page, deal.id), column(page, "Proposal").locator(".col-body"));
  await expect(page.getByText(/The deal wasn't moved\. That deal doesn't exist/)).toBeVisible();
});

test("a column shows 5 cards with 'N more' for the rest, and a card dropped below them stays in view", async ({
  page,
  api,
}) => {
  const before = await api.get<Board>("/pipeline");
  const newCount = before.columns[0].count;
  expect(newCount).toBeGreaterThan(5);
  await page.goto("/pipeline");
  const col = column(page, "New");
  await expect(col.locator(".card")).toHaveCount(5);
  await expect(col.getByRole("button", { name: "Show " + Math.min(newCount - 5, 50) + " more in New" })).toHaveText(
    `${newCount - 5} more`,
  );

  // Drop a Qualified card on the empty space under New's fifth card.
  const moving = column(page, "Qualified").locator(".card").first();
  const id = Number(await moving.getAttribute("data-deal"));
  const fifth = col.locator(".card").nth(4);
  const fifthId = Number(await fifth.getAttribute("data-deal"));
  const a = (await moving.boundingBox())!;
  const f = (await fifth.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 10, { steps: 4 });
  await page.mouse.move(f.x + f.width / 2, f.y + f.height + 60, { steps: 12 });
  await page.waitForTimeout(80);
  await page.mouse.up();

  await expect(col.locator(`[data-deal="${id}"]`)).toBeVisible();
  await expect(col.locator(".card").nth(5)).toHaveAttribute("data-deal", String(id));
  await expect.poll(async () => (await api.get<Deal>(`/deals/${id}`)).stage).toBe("new");
  const after = await api.get<Board>("/pipeline");
  const order = after.columns[0].deals.map((d: { id: number }) => d.id);
  expect(order.indexOf(id)).toBe(order.indexOf(fifthId) + 1);

  // After a reload the column is back to 5; "more" and "Show fewer" work.
  await page.reload();
  await expect(col.locator(".card")).toHaveCount(5);
  await col.getByRole("button", { name: /^Show \d+ more in New$/ }).click();
  await expect(col.locator(".card")).toHaveCount(newCount + 1);
  await col.getByRole("button", { name: "Show fewer in New" }).click();
  await expect(col.locator(".card")).toHaveCount(5);
});

test("dragging back and forth over full columns and cancelling leaves them at 5 cards", async ({ page }) => {
  await page.goto("/pipeline");
  const newCol = column(page, "New");
  const qualified = column(page, "Qualified");
  await expect(newCol.locator(".card")).toHaveCount(5);
  await expect(qualified.locator(".card")).toHaveCount(5);

  // Pick up a Proposal card and cross New and Qualified several times.
  const moving = column(page, "Proposal").locator(".card").first();
  const a = (await moving.boundingBox())!;
  const centre = async (col: typeof newCol) => {
    const box = (await col.locator(".card").nth(2).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 10, { steps: 4 });
  for (let i = 0; i < 3; i++) {
    for (const col of [newCol, qualified]) {
      const p = await centre(col);
      await page.mouse.move(p.x, p.y, { steps: 10 });
      await page.waitForTimeout(60);
      // While the card is over a full column, it shows one more card so none is pushed out.
      await expect(col.locator(".card:not(.placeholder)")).toHaveCount(5);
    }
  }
  await page.keyboard.press("Escape");
  await page.mouse.up();

  await expect(newCol.locator(".card")).toHaveCount(5);
  await expect(qualified.locator(".card")).toHaveCount(5);
});
