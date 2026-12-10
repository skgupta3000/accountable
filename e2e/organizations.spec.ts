import { expect, firstColumn, rowMenu, search, test } from "./fixtures";

test("add, search, sort, edit and delete an organization", async ({ page }) => {
  await page.goto("/organizations");
  await expect(page.getByRole("heading", { name: "Organizations", level: 1 })).toBeVisible();
  for (const h of ["Name", "Industry", "Website", "Contacts", "Deals"]) {
    await expect(page.getByRole("columnheader", { name: h })).toBeVisible();
  }

  await page.getByRole("button", { name: "New organization" }).click();
  const dialog = page.getByRole("dialog", { name: "New organization" });
  await dialog.getByRole("button", { name: "Add organization" }).click();
  await expect(dialog.getByText("Name is required.")).toBeVisible();
  await dialog.getByLabel(/^Name/).fill("Zephyr Testing Co");
  await dialog.getByLabel("Industry").fill("Software");
  await dialog.getByLabel("Website").fill("https://zephyr.test");
  await dialog.getByRole("button", { name: "Add organization" }).click();
  await expect(dialog).toBeHidden();

  await search(page, "Search organizations", "zephyr");
  expect(await firstColumn(page, "Organizations")).toEqual(["Zephyr Testing Co"]);

  await search(page, "Search organizations", "");
  const ascending = await firstColumn(page, "Organizations");
  expect(ascending).toEqual([...ascending].sort((a, b) => a.localeCompare(b)));
  await page.getByRole("button", { name: "Name" }).click();
  await expect(page).toHaveURL(/sort=name&dir=desc/);
  await expect.poll(() => firstColumn(page, "Organizations").then((r) => r[0])).toBe("Zephyr Testing Co");

  await rowMenu(page, "Zephyr Testing Co", "Edit");
  const edit = page.getByRole("dialog", { name: "Edit organization" });
  await expect(edit.getByLabel(/^Name/)).toHaveValue("Zephyr Testing Co");
  await edit.getByLabel(/^Name/).fill("Zephyr Labs");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("cell", { name: "Zephyr Labs", exact: true })).toBeVisible();

  await rowMenu(page, "Zephyr Labs", "Delete");
  const confirm = page.getByRole("dialog", { name: "Delete Zephyr Labs?" });
  await expect(confirm.getByText("Nothing else is affected.")).toBeVisible();
  await confirm.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("cell", { name: "Zephyr Labs", exact: true })).toBeHidden();
});

test("organization page shows its contacts and deals, and pre-fills new ones", async ({ page, api }) => {
  const org = await api.org("Quayside Ltd", { industry: "Retail" });
  await api.contact(org, "Pia Quay", { job_title: "Buyer" });
  await api.deal(org, "Quayside tills");
  await page.goto(`/organizations/${org.id}`);
  await expect(page.getByRole("heading", { name: "Quayside Ltd" })).toBeVisible();
  const contacts = page.getByRole("region", { name: "Contacts" });
  await expect(contacts.getByRole("link", { name: "Pia Quay" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Deals" }).getByRole("link", { name: "Quayside tills" })).toBeVisible();

  await contacts.getByRole("button", { name: "New contact" }).click();
  const form = page.getByRole("dialog", { name: "New contact" });
  await expect(form.getByLabel(/^Organization/)).toHaveValue(String(org.id));
  await form.getByLabel(/^Name/).fill("Quinn Quay");
  await form.getByRole("button", { name: "Add contact" }).click();
  await expect(contacts.getByRole("link", { name: "Quinn Quay" })).toBeVisible();

  await page.getByRole("region", { name: "Deals" }).getByRole("button", { name: "New deal" }).click();
  const dealForm = page.getByRole("dialog", { name: "New deal" });
  await expect(dealForm.getByLabel(/^Organization/)).toHaveValue(String(org.id));
  await dealForm.getByLabel(/^Name/).fill("Quayside kiosks");
  await dealForm.getByLabel(/Value/).fill("8000");
  await dealForm.getByRole("button", { name: "Add deal" }).click();
  await expect(page.getByRole("link", { name: "Quayside kiosks" })).toBeVisible();
});

test("an organization with contacts or deals can't be deleted", async ({ page, api }) => {
  const org = await api.org("Blocked Inc");
  await api.contact(org, "Bea Blocked");
  await api.deal(org, "Blocked deal");
  await page.goto(`/organizations/${org.id}`);
  await page.getByRole("button", { name: "Delete" }).click();
  const dialog = page.getByRole("dialog", { name: "Blocked Inc can't be deleted" });
  await expect(
    dialog.getByText("Blocked Inc can't be deleted while it has 1 contact and 1 deal. Move or delete them first."),
  ).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Bea Blocked" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Delete" })).toHaveCount(0);
  await dialog.getByRole("link", { name: "Blocked deal" }).click();
  await expect(page.getByRole("heading", { name: "Blocked deal" })).toBeVisible();
});
