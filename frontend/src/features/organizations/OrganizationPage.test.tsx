import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { orgList } from "../../test/fixtures";
import { aDeal, anOrganizationRecord } from "../../test/records";
import { mockApi, renderWithApp } from "../../test/render";
import { OrganizationPage } from "./OrganizationPage";

function setup(record: unknown = anOrganizationRecord()) {
  const calls = mockApi({
    "GET /api/organizations/1/delete-impact": () => ({
      can_delete: false,
      message: "Acme can't be deleted while it has 1 contact. Move or delete them first.",
      contacts: [{ id: 11, name: "Jane Doe" }],
    }),
    "GET /api/organizations/industries": () => [],
    "GET /api/organizations/1": () => record,
    "GET /api/organizations": orgList,
    "GET /api/contacts/options": () => [],
  });
  renderWithApp(<OrganizationPage />, { route: "/organizations/1", path: "/organizations/:id" });
  return { calls, user: userEvent.setup() };
}

describe("OrganizationPage", () => {
  it("shows the details, with the open value counting only open deals", async () => {
    setup();
    expect(await screen.findByRole("heading", { name: "Acme", level: 1 })).toBeInTheDocument();
    const details = screen.getByRole("region", { name: "Details" });
    expect(details).toHaveTextContent("Retail");
    expect(within(details).getByRole("link", { name: "acme.test" })).toBeInTheDocument();
    expect(details).toHaveTextContent("Open value$12,500"); // the won pilot isn't open
    expect(details).toHaveTextContent("NotesNone");
    expect(screen.getByRole("link", { name: "Organizations" })).toHaveAttribute("href", "/organizations");
  });

  it("lists its contacts and deals, with links, stages and Late badges", async () => {
    setup(
      anOrganizationRecord({
        deals: [aDeal({ is_late: true }), aDeal({ id: 22, name: "Pilot", contact_id: null, contact_name: null })],
      }),
    );
    const contacts = await screen.findByRole("region", { name: "Contacts" });
    expect(within(contacts).getByRole("link", { name: "Jane Doe" })).toHaveAttribute("href", "/contacts/11");
    expect(contacts).toHaveTextContent("Customer");
    const deals = screen.getByRole("region", { name: "Deals" });
    const late = within(deals).getByRole("link", { name: "Acme renewal" }).closest("tr")!;
    expect(late).toHaveTextContent("Late");
    expect(late).toHaveTextContent("Proposal");
    expect(within(deals).getByRole("link", { name: "Pilot" }).closest("tr")).toHaveTextContent("None");
  });

  it("says so when it has no contacts, deals or details yet", async () => {
    setup(anOrganizationRecord({ contacts: [], deals: [], industry: null, website: null, notes: "Met at a fair" }));
    expect(await screen.findByText("No contacts yet.")).toBeInTheDocument();
    expect(screen.getByText("No deals yet.")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Details" })).toHaveTextContent("IndustryNot setWebsiteNot set");
    expect(screen.getByText("Met at a fair")).toBeInTheDocument();
  });

  it("says when the organization doesn't exist", async () => {
    mockApi({
      "GET /api/organizations/1": () => new Response(JSON.stringify({ detail: "Not found" }), { status: 404 }),
    });
    renderWithApp(<OrganizationPage />, { route: "/organizations/1", path: "/organizations/:id" });
    expect(await screen.findByText(/That organization doesn't exist/)).toBeInTheDocument();
  });

  it("opens the edit, new contact and new deal forms, filled in for this organization", async () => {
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: "Edit" }));
    expect(
      within(await screen.findByRole("dialog", { name: "Edit organization" })).getByLabelText(/^Name/),
    ).toHaveValue("Acme");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await user.click(screen.getByRole("button", { name: "New contact" }));
    const contact = await screen.findByRole("dialog", { name: "New contact" });
    await waitFor(() => expect(within(contact).getByLabelText(/^Organization/)).toHaveValue("1"));
    await user.click(within(contact).getByRole("button", { name: "Cancel" }));

    await user.click(screen.getByRole("button", { name: "New deal" }));
    const deal = await screen.findByRole("dialog", { name: "New deal" });
    await waitFor(() => expect(within(deal).getByLabelText(/^Organization/)).toHaveValue("1"));
  });

  it("explains why it can't be deleted, linking to what's in the way", async () => {
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Acme can't be deleted" });
    expect(await within(dialog).findByText(/Move or delete them first/)).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Delete" })).toBeNull();
    await user.click(within(dialog).getByRole("link", { name: "Jane Doe" }));
    expect(screen.getByTestId("location")).toHaveTextContent("/contacts/11");
  });
});
