import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { contactOptions, orgList } from "../../test/fixtures";
import { aDeal, listOf } from "../../test/records";
import { mockApi, renderWithApp } from "../../test/render";
import { DealsPage } from "./DealsPage";

const RENEWAL = aDeal({ is_late: true, close_date: "2026-11-15" });
const PILOT = aDeal({ id: 22, name: "Acme pilot", stage: "won", contact_id: null, contact_name: null });

function setup(rows = [RENEWAL, PILOT], route = "/deals") {
  const calls = mockApi({
    "GET /api/deals/22/delete-impact": () => ({ can_delete: true, message: "2 activities will be deleted." }),
    "GET /api/deals": () => listOf(rows),
    "GET /api/organizations": orgList,
    "GET /api/contacts/options": contactOptions,
    "DELETE /api/deals/22": () => undefined,
  });
  renderWithApp(<DealsPage />, { route });
  return { calls, user: userEvent.setup() };
}

describe("DealsPage", () => {
  it("lists deals with their stage, money, close date and links", async () => {
    const { user } = setup();
    const late = (await screen.findByText("Acme renewal")).closest("tr")!;
    expect(late).toHaveTextContent("Late");
    expect(late).toHaveTextContent("Proposal");
    expect(late).toHaveTextContent("$12,500");
    expect(late).toHaveTextContent("50%");
    expect(late).toHaveTextContent("$6,250");
    expect(within(late).getByRole("link", { name: "Acme" })).toHaveAttribute("href", "/organizations/1");
    expect(within(late).getByRole("link", { name: "Jane Doe" })).toHaveAttribute("href", "/contacts/11");
    const won = screen.getByText("Acme pilot").closest("tr")!;
    expect(won).toHaveTextContent("Won");
    expect(won).toHaveTextContent("None");
    await user.click(screen.getByText("Acme pilot"));
    expect(screen.getByTestId("location")).toHaveTextContent("/deals/22");
  });

  it("clicking a link in a row follows the link, not the row", async () => {
    const { user } = setup();
    await user.click(await screen.findByRole("link", { name: "Jane Doe" }));
    expect(screen.getByTestId("location")).toHaveTextContent("/contacts/11");
  });

  it("filters by stage, or to late deals, with tabs kept in the address", async () => {
    const { user } = setup();
    await screen.findByText("Acme renewal");
    await user.click(screen.getByRole("tab", { name: "Proposal" }));
    expect(screen.getByTestId("location")).toHaveTextContent("/deals?stage=proposal");
    await user.click(screen.getByRole("tab", { name: "Late" }));
    expect(screen.getByTestId("location")).toHaveTextContent("/deals?late=true");
    expect(screen.getByRole("tab", { name: "Late" })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("tab", { name: "All" }));
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/deals$/);
  });

  it("says when there are none yet", async () => {
    setup([]);
    expect(await screen.findByText("No deals yet.")).toBeInTheDocument();
  });

  it("says when a tab has no matches", async () => {
    setup([], "/deals?late=true");
    expect(await screen.findByText("No deals match.")).toBeInTheDocument();
  });

  it("opens a new deal, and edits and deletes from the row menu", async () => {
    const { user, calls } = setup();
    await user.click(screen.getByRole("button", { name: "New deal" }));
    await user.click(
      within(await screen.findByRole("dialog", { name: "New deal" })).getByRole("button", { name: "Cancel" }),
    );

    await user.click(await screen.findByRole("button", { name: "Actions for Acme pilot" }));
    await user.click(await screen.findByRole("menuitem", { name: "Edit" }));
    const edit = await screen.findByRole("dialog", { name: "Edit deal" });
    expect(within(edit).getByLabelText(/^Name/)).toHaveValue("Acme pilot");
    await user.click(within(edit).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user.click(screen.getByRole("button", { name: "Actions for Acme pilot" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const remove = await screen.findByRole("dialog", { name: "Delete Acme pilot?" });
    await user.click(await within(remove).findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE" && c.url === "/api/deals/22")).toBe(true));
  });
});
