import { expect, firstColumn, rowMenu, search, test, today } from "./fixtures";

test("add, search, sort, edit and delete a deal", async ({ page, api }) => {
  const org = await api.org("Heron Holdings");
  await api.contact(org, "Hal Heron", { job_title: "CEO" });
  await page.goto("/deals");
  for (const h of ["Name", "Organization", "Contact", "Stage", "Value", "Probability", "Expected", "Close date"]) {
    await expect(page.getByRole("columnheader", { name: h })).toBeVisible();
  }
  await page.getByRole("button", { name: "New deal" }).click();
  const form = page.getByRole("dialog", { name: "New deal" });
  await form.getByLabel(/^Name/).fill("Heron harbour cranes");
  await form.getByLabel(/^Organization/).selectOption({ label: "Heron Holdings" });
  await form.getByLabel("Main contact").selectOption({ label: "Hal Heron, CEO" });
  await form.getByLabel(/Value/).fill("125,000");
  await form.getByRole("button", { name: "Add deal" }).click();
  await expect(form).toBeHidden();

  await search(page, "Search deals", "heron");
  const row = page.getByRole("row", { name: /Heron harbour cranes/ });
  await expect(row).toContainText("$125,000");
  await expect(row).toContainText("Hal Heron");
  await expect(row).toContainText("10%");
  await expect(row).toContainText("$12,500");

  await api.deal(org, "Heron small job", { value: 50_000 });
  await page.reload();
  await page.getByRole("button", { name: "Value" }).click();
  await expect.poll(() => firstColumn(page, "Deals")).toEqual(["Heron small job", "Heron harbour cranes"]);
  await page.getByRole("button", { name: "Value" }).click();
  await expect.poll(() => firstColumn(page, "Deals")).toEqual(["Heron harbour cranes", "Heron small job"]);

  await rowMenu(page, "Heron small job", "Edit");
  const edit = page.getByRole("dialog", { name: "Edit deal" });
  await edit.getByLabel(/^Name/).fill("Heron dock survey");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("cell", { name: "Heron dock survey", exact: true })).toBeVisible();

  await rowMenu(page, "Heron dock survey", "Delete");
  const confirm = page.getByRole("dialog", { name: "Delete Heron dock survey?" });
  await expect(confirm.getByText("Nothing else is affected.")).toBeVisible();
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("cell", { name: "Heron dock survey", exact: true })).toBeHidden();
});

test("the deal form narrows contacts to the organization and fills in probability by stage", async ({ page, api }) => {
  const a = await api.org("Avocet Air");
  const b = await api.org("Bittern Boats");
  await api.contact(a, "Ann Avocet");
  await api.contact(b, "Bill Bittern");
  await page.goto("/deals");
  await page.getByRole("button", { name: "New deal" }).click();
  const form = page.getByRole("dialog", { name: "New deal" });
  await form.getByLabel(/^Organization/).selectOption({ label: "Avocet Air" });
  const contact = form.getByLabel("Main contact");
  await expect(contact.getByRole("option", { name: "Ann Avocet" })).toBeAttached();
  await expect(contact.getByRole("option", { name: "Bill Bittern" })).toHaveCount(0);
  await contact.selectOption({ label: "Ann Avocet" });
  await form.getByLabel(/^Organization/).selectOption({ label: "Bittern Boats" });
  await expect(contact).toHaveValue("");
  await expect(contact.getByRole("option", { name: "Bill Bittern" })).toBeAttached();

  await form.getByLabel("Stage").selectOption("negotiation");
  await expect(form.getByLabel(/Probability/)).toHaveValue("75");
  await form.getByLabel(/Probability/).fill("80");
  await form.getByLabel(/^Name/).fill("Bittern refit");
  await form.getByLabel(/Value/).fill("20000");
  await form.getByRole("button", { name: "Add deal" }).click();
  await search(page, "Search deals", "Bittern refit");
  const row = page.getByRole("row", { name: /Bittern refit/ });
  await expect(row).toContainText("Negotiation");
  await expect(row).toContainText("80%");
});

test("late deals stand out in the table and on the deal page", async ({ page, api }) => {
  const org = await api.org("Curlew Ltd");
  await api.deal(org, "Curlew overdue", { close_date: today(-3), stage: "proposal" });
  await api.deal(org, "Curlew on time", { close_date: today(10) });
  await api.deal(org, "Curlew won", { close_date: today(-3), stage: "won" });
  await page.goto("/deals?q=curlew");
  const late = page.getByRole("row", { name: /Curlew overdue/ });
  await expect(late.getByText("Late", { exact: true })).toBeVisible();
  await expect(late.locator(".late-text")).toBeVisible();
  for (const name of ["Curlew on time", "Curlew won"]) {
    await expect(page.getByRole("row", { name: new RegExp(name) }).getByText("Late", { exact: true })).toHaveCount(0);
  }
  await page.getByRole("tab", { name: "Late" }).click();
  await expect.poll(() => firstColumn(page, "Deals")).toEqual(["Curlew overdue"]);
  await page.getByRole("cell", { name: /^Curlew overdue/ }).click();
  await expect(page.getByRole("region", { name: "Details" }).getByText("Late", { exact: true })).toBeVisible();
});

test("deal page shows its details and timeline", async ({ page, api }) => {
  const org = await api.org("Dunlin Data");
  const dan = await api.contact(org, "Dan Dunlin");
  const deal = await api.deal(org, "Dunlin warehouse", {
    contact_id: dan.id,
    value: 4_000_000,
    stage: "proposal",
    close_date: today(30),
  });
  await api.activity({ deal_id: deal.id, description: "Sent the proposal" });
  await page.goto(`/deals/${deal.id}`);
  const details = page.getByRole("region", { name: "Details" });
  await expect(details).toContainText("Proposal");
  await expect(details).toContainText("$40,000");
  await expect(details).toContainText("50%");
  await expect(details).toContainText("$20,000");
  await expect(details.getByRole("link", { name: "Dunlin Data" })).toBeVisible();
  await expect(details.getByRole("link", { name: "Dan Dunlin" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Timeline" }).getByText("Sent the proposal")).toBeVisible();

  await page.getByRole("button", { name: "Edit" }).click();
  const form = page.getByRole("dialog", { name: "Edit deal" });
  await form.getByLabel("Stage").selectOption("negotiation");
  await expect(form.getByLabel(/Probability/)).toHaveValue("75");
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(details).toContainText("75%");
  await expect(page.getByRole("list", { name: "Timeline" })).toContainText("Moved from Proposal to Negotiation");
});
