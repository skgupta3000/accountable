import { expect, test } from "./fixtures";

test("log a note, call and email on a contact and a deal; shared ones show in both timelines", async ({
  page,
  api,
}) => {
  const org = await api.org("Eider Estates");
  const eve = await api.contact(org, "Eve Eider");
  const deal = await api.deal(org, "Eider lease", { contact_id: eve.id });

  await page.goto(`/contacts/${eve.id}`);
  const timeline = page.getByRole("list", { name: "Timeline" });
  const log = async (type: string, text: string, linkDeal = false) => {
    await page.getByRole("button", { name: "Log activity" }).click();
    const form = page.getByRole("dialog", { name: "Log activity" });
    await form.locator(".type-picker label", { hasText: type }).click();
    await form.getByRole("textbox", { name: /Description|What was said/ }).fill(text);
    if (linkDeal) await form.getByLabel("Deal").selectOption({ label: "Eider lease" });
    await form.getByRole("button", { name: "Log activity" }).click();
    await expect(form).toBeHidden();
  };
  await log("Note", "First note about Eve");
  await log("Call", "Call with Eve about the lease", true);
  await log("Email", "Emailed Eve the draft");
  await expect(timeline.locator("> li .entry-text")).toHaveText([
    "Emailed Eve the draft",
    "Call with Eve about the lease",
    "First note about Eve",
  ]);

  await page.goto(`/deals/${deal.id}`);
  await expect(timeline.getByText("Call with Eve about the lease")).toBeVisible();
  await expect(timeline.getByText("First note about Eve")).toHaveCount(0);
  await page.getByRole("button", { name: "Log activity" }).click();
  const form = page.getByRole("dialog", { name: "Log activity" });
  await expect(form.getByLabel("Deal")).toHaveValue(String(deal.id));
  await form.locator(".type-picker label", { hasText: "Note" }).click();
  await form.getByRole("textbox", { name: /Description/ }).fill("Deal-only note");
  await form.getByLabel("Contact", { exact: true }).selectOption("");
  await form.getByRole("button", { name: "Log activity" }).click();
  await expect(timeline.locator("> li .entry-text").first()).toHaveText("Deal-only note");
});

test("edit and delete an activity", async ({ page, api }) => {
  const org = await api.org("Fulmar Foods");
  const fay = await api.contact(org, "Fay Fulmar");
  await api.activity({ contact_id: fay.id, description: "Typo in this note" });
  await page.goto(`/contacts/${fay.id}`);
  await page.getByRole("button", { name: "Actions for Typo in this note" }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  const form = page.getByRole("dialog", { name: "Edit activity" });
  await form.getByRole("textbox", { name: /Description/ }).fill("Fixed note");
  await form.getByRole("button", { name: "Save changes" }).click();
  const timeline = page.getByRole("list", { name: "Timeline" });
  await expect(timeline.getByText("Fixed note")).toBeVisible();
  await page.getByRole("button", { name: "Actions for Fixed note" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("dialog", { name: "Delete this activity?" }).getByRole("button", { name: "Delete" }).click();
  await expect(timeline).toHaveCount(0);
  await expect(page.getByText("Nothing logged yet.")).toBeVisible();
});

test("a stage change adds a timeline entry that can't be edited", async ({ page, api }) => {
  const org = await api.org("Grebe Group");
  const gus = await api.contact(org, "Gus Grebe");
  const deal = await api.deal(org, "Grebe upgrade", { contact_id: gus.id });
  await api.post(`/deals/${deal.id}/move`, { stage: "qualified" });
  await page.goto(`/deals/${deal.id}`);
  const line = page.locator('li[data-type="stage_change"]');
  await expect(line).toHaveText(/Moved from New to Qualified/);
  await expect(line.getByRole("button")).toHaveCount(0);
  await page.goto(`/contacts/${gus.id}`);
  await expect(page.locator('li[data-type="stage_change"]')).toHaveText(/Moved from New to Qualified/);
});

test("logging from a deal lists that organization's contacts first", async ({ page, api }) => {
  const home = await api.org("Harrier Haulage");
  const other = await api.org("Aardvark Analytics");
  await api.contact(home, "Zoe Harrier");
  await api.contact(other, "Abe Aardvark");
  const deal = await api.deal(home, "Harrier fleet");
  await page.goto(`/deals/${deal.id}`);
  await page.getByRole("button", { name: "Log activity" }).click();
  const picker = page.getByRole("dialog", { name: "Log activity" }).getByLabel("Contact", { exact: true });
  await expect(picker.locator("optgroup").first()).toHaveAttribute("label", "At Harrier Haulage");
  await expect(picker.locator("optgroup").first().locator("option")).toHaveText(["Zoe Harrier"]);
  // Someone at another organization can still be picked (Concern 11).
  await expect(picker.locator("option", { hasText: "Abe Aardvark" })).toBeAttached();
});

test("a follow-up can be marked done from the timeline", async ({ page, api }) => {
  const org = await api.org("Ibis Insurance");
  const ian = await api.contact(org, "Ian Ibis");
  await api.activity({ contact_id: ian.id, description: "Send the quote", follow_up_date: "2020-01-02" });
  await page.goto(`/contacts/${ian.id}`);
  const box = page.getByRole("checkbox", { name: "Follow-up done: Send the quote" });
  await expect(page.locator(".follow-up.overdue")).toContainText("Overdue");
  await box.check();
  await expect(page.locator(".follow-up.done")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Follow-up done: Send the quote" })).toBeChecked();
});
