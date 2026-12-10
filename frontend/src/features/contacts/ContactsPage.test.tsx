import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { orgList } from "../../test/fixtures";
import { aContact, listOf } from "../../test/records";
import { mockApi, renderWithApp } from "../../test/render";
import { ContactsPage } from "./ContactsPage";

const JANE = aContact();
const BOB = aContact({ id: 12, name: "Bob Ray", job_title: null, email: null, phone: null, status: "lead" });

function setup(rows = [JANE, BOB], route = "/contacts") {
  const calls = mockApi({
    "GET /api/contacts/12/delete-impact": () => ({ can_delete: true, message: "Nothing else is deleted." }),
    "GET /api/contacts/12": () => ({ ...BOB, organization: { id: 1, name: "Acme" }, deals: [], timeline: [] }),
    "GET /api/contacts": () => listOf(rows),
    "GET /api/organizations": orgList,
    "DELETE /api/contacts/12": () => undefined,
  });
  renderWithApp(<ContactsPage />, { route });
  return { calls, user: userEvent.setup() };
}

describe("ContactsPage", () => {
  it("lists contacts with their organization and status, and opens one on click", async () => {
    const { user } = setup();
    const row = (await screen.findByText("Jane Doe")).closest("tr")!;
    expect(within(row).getByRole("link", { name: "Acme" })).toHaveAttribute("href", "/organizations/1");
    expect(row).toHaveTextContent("CFO");
    expect(row).toHaveTextContent("Customer");
    await user.click(screen.getByText("Bob Ray"));
    expect(screen.getByTestId("location")).toHaveTextContent("/contacts/12");
  });

  it("filters by status with tabs kept in the address", async () => {
    const { user, calls } = setup();
    await screen.findByText("Jane Doe");
    expect(screen.getByRole("tab", { name: "All" })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("tab", { name: "Leads" }));
    expect(screen.getByTestId("location")).toHaveTextContent("/contacts?status=lead");
    expect(screen.getByRole("tab", { name: "Leads" })).toHaveAttribute("aria-selected", "true");
    await waitFor(() => expect(calls.at(-1)?.url).toContain("status=lead"));
  });

  it("says when there are none yet", async () => {
    setup([]);
    expect(await screen.findByText("No contacts yet.")).toBeInTheDocument();
  });

  it("says when a tab or search has no matches", async () => {
    setup([], "/contacts?status=qualified");
    expect(await screen.findByText("No qualified match.")).toBeInTheDocument();
  });

  it("says when a search has no matches on the All tab", async () => {
    setup([], "/contacts?q=zebra");
    expect(await screen.findByText("No contacts match.")).toBeInTheDocument();
  });

  it("starts a new contact with the status of the tab it's on", async () => {
    const { user } = setup(undefined, "/contacts?status=qualified");
    await user.click(screen.getByRole("button", { name: "New contact" }));
    const dialog = await screen.findByRole("dialog", { name: "New contact" });
    expect(within(dialog).getByLabelText("Status")).toHaveValue("qualified");
  });

  it("edits and deletes from the row menu", async () => {
    const { user, calls } = setup();
    await screen.findByText("Bob Ray");
    await user.click(screen.getByRole("button", { name: "Actions for Bob Ray" }));
    await user.click(await screen.findByRole("menuitem", { name: "Edit" }));
    const edit = await screen.findByRole("dialog", { name: "Edit contact" });
    expect(within(edit).getByLabelText(/^Name/)).toHaveValue("Bob Ray");
    await user.click(within(edit).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user.click(screen.getByRole("button", { name: "Actions for Bob Ray" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const remove = await screen.findByRole("dialog", { name: "Delete Bob Ray?" });
    await user.click(await within(remove).findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE" && c.url === "/api/contacts/12")).toBe(true));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
