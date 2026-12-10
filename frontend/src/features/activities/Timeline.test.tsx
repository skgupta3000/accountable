import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import type { Activity } from "../../lib/types";
import { contactOptions, orgList } from "../../test/fixtures";
import { anActivity } from "../../test/records";
import { mockApi, renderWithApp } from "../../test/render";
import { Timeline } from "./Timeline";

const STAGE_CHANGE = anActivity({
  id: 30,
  type: "stage_change",
  description: "Moved",
  from_stage: "qualified",
  to_stage: "proposal",
  editable: false,
});
const CALL = anActivity({ follow_up_date: "2026-12-20" });
const NOTE = anActivity({ id: 32, type: "note", description: "Sent the price list", deal_id: null, deal_name: null });
const CONTEXT = { contact: { id: 11, name: "Jane Doe", organization_id: 1 } };

function setup(activities: Activity[], showing: "contact" | "deal" = "contact", routes = {}) {
  const calls = mockApi({
    "GET /api/organizations": orgList,
    "GET /api/contacts/options": contactOptions,
    "GET /api/deals": () => ({ items: [], total: 0, page: 1, page_size: 200 }),
    "PATCH /api/activities/31": (body) => ({ ...CALL, ...(body as object) }),
    "DELETE /api/activities/32": () => undefined,
    ...routes,
  });
  renderWithApp(<Timeline activities={activities} context={CONTEXT} showing={showing} />);
  return { calls, user: userEvent.setup() };
}

describe("Timeline", () => {
  it("shows stage changes as a line, and links each entry to the other record", () => {
    setup([STAGE_CHANGE, CALL, NOTE]);
    const items = within(screen.getByRole("list", { name: "Timeline" })).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Moved from Qualified to Proposal");
    expect(within(items[0]).queryByRole("button")).toBeNull();
    expect(within(items[1]).getByRole("link", { name: "Acme renewal" })).toHaveAttribute("href", "/deals/21");
    expect(within(items[2]).queryByRole("link")).toBeNull();
  });

  it("links to the contact when shown on a deal", () => {
    setup([CALL], "deal");
    expect(screen.getByRole("link", { name: "Jane Doe" })).toHaveAttribute("href", "/contacts/11");
  });

  it("says when nothing is logged yet", () => {
    setup([]);
    expect(screen.getByText("Nothing logged yet.")).toBeInTheDocument();
  });

  it("ticks a follow-up done and saves it", async () => {
    const { user, calls } = setup([CALL]);
    const box = screen.getByRole("checkbox", { name: "Follow-up done: Talked about the renewal" });
    expect(box.closest("label")).toHaveTextContent("Follow up 20 Dec");
    await user.click(box);
    expect(box).toBeChecked();
    await waitFor(() =>
      expect(calls.find((c) => c.method === "PATCH")).toMatchObject({
        url: "/api/activities/31",
        body: { follow_up_done: true },
      }),
    );
  });

  it("marks an overdue follow-up, and unticks it if the change can't be saved", async () => {
    const overdue = anActivity({ follow_up_date: "2026-11-20", overdue: true });
    const { user } = setup([overdue], "contact", {
      "PATCH /api/activities/31": () => new Response(JSON.stringify({ detail: "Database is busy." }), { status: 503 }),
    });
    const box = screen.getByRole("checkbox");
    expect(box.closest("label")).toHaveTextContent("Overdue · 20 Nov");
    await user.click(box);
    expect(await screen.findByText("Database is busy.")).toBeInTheDocument();
    expect(box).not.toBeChecked();
  });

  it("follows the saved value when it changes elsewhere", async () => {
    const calls = mockApi({});
    function SavedElsewhere() {
      const [done, setDone] = useState(false);
      return (
        <>
          <button onClick={() => setDone(true)}>Saved elsewhere</button>
          <Timeline activities={[{ ...CALL, follow_up_done: done }]} context={CONTEXT} showing="contact" />
        </>
      );
    }
    renderWithApp(<SavedElsewhere />);
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Saved elsewhere" }));
    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(calls).toEqual([]);
  });

  it("opens an entry for editing from its menu", async () => {
    const { user } = setup([NOTE]);
    await user.click(screen.getByRole("button", { name: "Actions for Sent the price list" }));
    await user.click(await screen.findByRole("menuitem", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit activity" });
    expect(within(dialog).getByLabelText(/^Description/)).toHaveValue("Sent the price list");
  });

  it("logs a new activity for this contact", async () => {
    const { user } = setup([]);
    await user.click(screen.getByRole("button", { name: "Log activity" }));
    expect(await screen.findByRole("dialog", { name: "Log activity" })).toBeInTheDocument();
  });

  it("can be cancelled, and shows why if the entry can't be deleted", async () => {
    const { user } = setup([NOTE]);
    await user.click(screen.getByRole("button", { name: "Actions for Sent the price list" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete this activity?" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    mockApi({
      "DELETE /api/activities/32": () => new Response(JSON.stringify({ detail: "Database is busy." }), { status: 503 }),
    });
    await user.click(screen.getByRole("button", { name: "Actions for Sent the price list" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Database is busy.")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Delete this activity?" })).toBeInTheDocument();
  });

  it("closes the delete dialog once the entry is deleted", async () => {
    const { user, calls } = setup([NOTE]);
    await user.click(screen.getByRole("button", { name: "Actions for Sent the price list" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(calls.some((c) => c.method === "DELETE" && c.url === "/api/activities/32")).toBe(true);
  });
});
