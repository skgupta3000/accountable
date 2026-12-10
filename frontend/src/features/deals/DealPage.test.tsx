import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { contactOptions, orgList } from "../../test/fixtures";
import { aDealRecord } from "../../test/records";
import { mockApi, renderWithApp } from "../../test/render";
import { DealPage } from "./DealPage";

function setup(record: unknown = aDealRecord()) {
  const calls = mockApi({
    "GET /api/deals/21/delete-impact": () => ({ can_delete: true, message: "1 activity will be deleted." }),
    "GET /api/deals/21": () => record,
    "GET /api/deals": () => ({ items: [], total: 0, page: 1, page_size: 200 }),
    "GET /api/organizations": orgList,
    "GET /api/contacts/options": contactOptions,
    "DELETE /api/deals/21": () => undefined,
  });
  renderWithApp(<DealPage />, { route: "/deals/21", path: "/deals/:id" });
  return { calls, user: userEvent.setup() };
}

describe("DealPage", () => {
  it("shows the deal's money, dates and who it's with", async () => {
    setup();
    expect(await screen.findByRole("heading", { name: "Acme renewal", level: 1 })).toBeInTheDocument();
    const details = screen.getByRole("region", { name: "Details" });
    expect(details).toHaveTextContent("Proposal");
    expect(details).toHaveTextContent("Value$12,500");
    expect(details).toHaveTextContent("Probability50%");
    expect(details).toHaveTextContent("Expected revenue$6,250");
    expect(details).toHaveTextContent("Close date");
    expect(details).not.toHaveTextContent("Late");
    expect(within(details).getByRole("link", { name: "Acme" })).toHaveAttribute("href", "/organizations/1");
    expect(within(details).getByRole("link", { name: "Jane Doe" })).toHaveAttribute("href", "/contacts/11");
    expect(
      within(screen.getByRole("list", { name: "Timeline" })).getByRole("link", { name: "Jane Doe" }),
    ).toBeVisible();
  });

  it("marks a late deal, and says what's not set", async () => {
    setup(aDealRecord({ is_late: true, contact: null, contact_id: null, contact_name: null }));
    const details = await screen.findByRole("region", { name: "Details" });
    expect(details).toHaveTextContent("Late");
    expect(details).toHaveTextContent("Main contactNone");
  });

  it("says when there's no close date", async () => {
    setup(aDealRecord({ close_date: null }));
    expect(await screen.findByRole("region", { name: "Details" })).toHaveTextContent("Close dateNot set");
  });

  it("says when the deal doesn't exist", async () => {
    mockApi({ "GET /api/deals/21": () => new Response(JSON.stringify({ detail: "Not found" }), { status: 404 }) });
    renderWithApp(<DealPage />, { route: "/deals/21", path: "/deals/:id" });
    expect(await screen.findByText(/That deal doesn't exist/)).toBeInTheDocument();
  });

  it("opens the edit form filled in, and goes back to the deals once deleted", async () => {
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: "Edit" }));
    const edit = await screen.findByRole("dialog", { name: "Edit deal" });
    expect(within(edit).getByLabelText(/^Name/)).toHaveValue("Acme renewal");
    await user.click(within(edit).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user.click(screen.getByRole("button", { name: "Delete" }));
    const remove = await screen.findByRole("dialog", { name: "Delete Acme renewal?" });
    await user.click(await within(remove).findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent(/^\/deals$/));
  });
});
