import { expect, firstColumn, rowMenu, search, test } from "./fixtures";

test("add a lead, a qualified contact and a customer; filter, search, sort and edit", async ({ page, api }) => {
  await api.org("Kittiwake Ltd");
  await page.goto("/contacts");
  for (const h of ["Name", "Organization", "Job title", "Email", "Phone", "Status"]) {
    await expect(page.getByRole("columnheader", { name: h })).toBeVisible();
  }
  for (const [name, status] of [
    ["Kit Lead", "Lead"],
    ["Kit Qualified", "Qualified"],
    ["Kit Customer", "Customer"],
  ]) {
    await page.getByRole("button", { name: "New contact" }).click();
    const form = page.getByRole("dialog", { name: "New contact" });
    await form.getByLabel(/^Name/).fill(name);
    await form.getByLabel(/^Organization/).selectOption({ label: "Kittiwake Ltd" });
    await form.getByLabel("Status").selectOption({ label: status });
    await form.getByRole("button", { name: "Add contact" }).click();
    await expect(form).toBeHidden();
  }

  await search(page, "Search contacts", "kittiwake");
  expect(await firstColumn(page, "Contacts")).toEqual(["Kit Customer", "Kit Lead", "Kit Qualified"]);
  for (const [tab, names] of [
    ["Leads", ["Kit Lead"]],
    ["Qualified", ["Kit Qualified"]],
    ["Customers", ["Kit Customer"]],
    ["All", ["Kit Customer", "Kit Lead", "Kit Qualified"]],
  ] as const) {
    await page.getByRole("tab", { name: tab }).click();
    await expect.poll(() => firstColumn(page, "Contacts")).toEqual(names);
  }
  await page.getByRole("tab", { name: "Leads" }).click();
  await expect(page).toHaveURL(/status=lead/);

  await page.getByRole("tab", { name: "All" }).click();
  await page.getByRole("button", { name: "Name" }).click();
  await expect.poll(() => firstColumn(page, "Contacts")).toEqual(["Kit Qualified", "Kit Lead", "Kit Customer"]);

  await rowMenu(page, "Kit Lead", "Edit");
  const edit = page.getByRole("dialog", { name: "Edit contact" });
  await edit.getByLabel("Job title").fill("Head of Buying");
  await edit.getByLabel("Status").selectOption("qualified");
  await edit.getByRole("button", { name: "Save changes" }).click();
  const row = page.getByRole("row", { name: /Kit Lead/ });
  await expect(row).toContainText("Head of Buying");
  await expect(row).toContainText("Qualified");
});

test("moving a contact to another organization warns, then clears them from its deals", async ({ page, api }) => {
  const from = await api.org("Old Co");
  await api.org("New Co");
  const jane = await api.contact(from, "Jane Mover");
  const deal = await api.deal(from, "Old Co renewal", { contact_id: jane.id });
  await page.goto(`/contacts/${jane.id}`);
  await page.getByRole("button", { name: "Edit" }).click();
  const form = page.getByRole("dialog", { name: "Edit contact" });
  await expect(form.getByLabel(/^Organization/)).toHaveValue(String(from.id));
  await form.getByLabel(/^Organization/).selectOption({ label: "New Co" });
  await expect(form.getByRole("alert")).toHaveText(
    "Moving Jane Mover to another organization removes them as main contact on 1 deal: Old Co renewal.",
  );
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("link", { name: "New Co" }).first()).toBeVisible();
  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByText("Main contact").locator("xpath=following-sibling::dd[1]")).toHaveText("None");
});

test("deleting a contact says what happens to linked records, then does it", async ({ page, api }) => {
  const org = await api.org("Gannet Group");
  const jane = await api.contact(org, "Jane Gannet");
  const deal = await api.deal(org, "Gannet deal", { contact_id: jane.id });
  await api.activity({ contact_id: jane.id, description: "Only about Jane" });
  await api.activity({ contact_id: jane.id, deal_id: deal.id, description: "About Jane and the deal" });

  await page.goto("/contacts");
  await search(page, "Search contacts", "Jane Gannet");
  await rowMenu(page, "Jane Gannet", "Delete");
  const confirm = page.getByRole("dialog", { name: "Delete Jane Gannet?" });
  await expect(
    confirm.getByText("1 deal will lose its main contact. 1 activity will be deleted. 1 activity stays on its deal."),
  ).toBeVisible();
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("cell", { name: "Jane Gannet", exact: true })).toBeHidden();

  await page.goto(`/deals/${deal.id}`);
  await expect(page.getByText("Main contact").locator("xpath=following-sibling::dd[1]")).toHaveText("None");
  const timeline = page.getByRole("list", { name: "Timeline" });
  await expect(timeline.getByText("About Jane and the deal")).toBeVisible();
  await expect(timeline.getByText("Only about Jane")).toHaveCount(0);
});

test("contact page shows their organization, deals and timeline", async ({ page, api }) => {
  const org = await api.org("Puffin Partners");
  const jane = await api.contact(org, "Jane Puffin", {
    job_title: "CFO",
    email: "jane@puffin.test",
    status: "customer",
  });
  await api.deal(org, "Puffin rollout", { contact_id: jane.id, stage: "proposal" });
  await api.activity({ contact_id: jane.id, type: "call", description: "Intro call with Jane" });
  await page.goto("/contacts");
  await search(page, "Search contacts", "Jane Puffin");
  await page.getByRole("cell", { name: "Jane Puffin", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Jane Puffin" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Puffin Partners" }).first()).toHaveAttribute(
    "href",
    `/organizations/${org.id}`,
  );
  await expect(page.getByRole("region", { name: "Deals" }).getByRole("link", { name: "Puffin rollout" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Timeline" }).getByText("Intro call with Jane")).toBeVisible();
  await expect(page.getByRole("region", { name: "Details" })).toContainText("Customer");
});
