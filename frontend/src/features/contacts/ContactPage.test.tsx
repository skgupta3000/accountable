import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { contactOptions, orgList } from "../../test/fixtures";
import { aContactRecord, aDeal } from "../../test/records";
import { mockApi, renderWithApp } from "../../test/render";
import { ContactPage } from "./ContactPage";

function setup(record: unknown = aContactRecord()) {
  const calls = mockApi({
    "GET /api/contacts/11/delete-impact": () => ({ can_delete: true, message: "1 deal will lose its main contact." }),
    "GET /api/contacts/11": () => record,
    "GET /api/contacts/options": contactOptions,
    "GET /api/organizations": orgList,
    "DELETE /api/contacts/11": () => undefined,
  });
  renderWithApp(<ContactPage />, { route: "/contacts/11", path: "/contacts/:id" });
  return { calls, user: userEvent.setup() };
}

describe("ContactPage", () => {
  it("shows the contact's details, their organization and how to reach them", async () => {
    setup();
    expect(await screen.findByRole("heading", { name: "Jane Doe", level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/CFO at/)).toBeInTheDocument();
    const details = screen.getByRole("region", { name: "Details" });
    expect(details).toHaveTextContent("Customer");
    expect(within(details).getByRole("link", { name: "Acme" })).toHaveAttribute("href", "/organizations/1");
    expect(within(details).getByRole("link", { name: "jane@acme.test" })).toHaveAttribute(
      "href",
      "mailto:jane@acme.test",
    );
    expect(details).toHaveTextContent("+1 (555) 010-0001");
  });

  it("lists the deals they're the main contact on, and their timeline", async () => {
    setup(aContactRecord({ deals: [aDeal({ is_late: true })] }));
    const deals = await screen.findByRole("region", { name: "Deals" });
    expect(within(deals).getByRole("link", { name: "Acme renewal" })).toHaveAttribute("href", "/deals/21");
    expect(deals).toHaveTextContent("Late");
    expect(deals).toHaveTextContent("$12,500");
    expect(within(screen.getByRole("list", { name: "Timeline" })).getByText("Talked about the renewal")).toBeVisible();
  });

  it("says what's not set, and when they're on no deals", async () => {
    setup(aContactRecord({ deals: [], job_title: null, email: null, phone: null }));
    expect(await screen.findByText("Not the main contact on any deals.")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Details" })).toHaveTextContent(
      "Job titleNot setEmailNot setPhoneNot set",
    );
  });

  it("says when the contact doesn't exist", async () => {
    mockApi({ "GET /api/contacts/11": () => new Response(JSON.stringify({ detail: "Not found" }), { status: 404 }) });
    renderWithApp(<ContactPage />, { route: "/contacts/11", path: "/contacts/:id" });
    expect(await screen.findByText(/That contact doesn't exist/)).toBeInTheDocument();
  });

  it("opens the edit and new deal forms, filled in for this contact", async () => {
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: "Edit" }));
    const edit = await screen.findByRole("dialog", { name: "Edit contact" });
    expect(within(edit).getByLabelText(/^Name/)).toHaveValue("Jane Doe");
    await user.click(within(edit).getByRole("button", { name: "Cancel" }));

    await user.click(screen.getByRole("button", { name: "New deal" }));
    const deal = await screen.findByRole("dialog", { name: "New deal" });
    await waitFor(() => expect(within(deal).getByLabelText(/^Organization/)).toHaveValue("1"));
    await waitFor(() => expect(within(deal).getByLabelText("Main contact")).toHaveValue("11"));
  });

  it("goes back to the contacts once deleted", async () => {
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Jane Doe?" });
    await user.click(await within(dialog).findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent(/^\/contacts$/));
  });
});
