import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { contactOptions } from "../../test/fixtures";
import { mockApi, renderWithApp } from "../../test/render";
import { ActivityForm, type ActivityContext } from "./ActivityForm";

function setup(context: ActivityContext) {
  const calls = mockApi({
    "GET /api/contacts/options": contactOptions,
    "GET /api/deals": () => ({
      items: [
        { id: 31, name: "Renewal" },
        { id: 32, name: "Upgrade" },
      ],
      total: 2,
      page: 1,
      page_size: 200,
    }),
    "POST /api/activities": (body) => ({ id: 1, ...(body as object) }),
  });
  renderWithApp(<ActivityForm open onOpenChange={() => {}} context={context} />);
  return { calls, user: userEvent.setup() };
}
const sent = (calls: ReturnType<typeof mockApi>) =>
  calls.find((c) => c.method === "POST")?.body as Record<string, unknown>;

describe("ActivityForm", () => {
  it("needs a contact or a deal", async () => {
    const { user, calls } = setup({});
    await user.type(screen.getByLabelText(/^Description/), "Called about pricing");
    await user.click(screen.getByRole("button", { name: "Log activity" }));
    expect(await screen.findByText("Link the activity to a contact, a deal or both.")).toBeInTheDocument();
    expect(sent(calls)).toBeUndefined();
  });

  it("needs a description", async () => {
    const { user } = setup({ contact: { id: 11, name: "Jane Doe", organization_id: 1 } });
    await user.click(screen.getByRole("button", { name: "Log activity" }));
    expect(await screen.findByText("Description is required.")).toBeInTheDocument();
  });

  it("is pre-filled from the contact it was opened from, with an optional follow-up", async () => {
    const { user, calls } = setup({ contact: { id: 11, name: "Jane Doe", organization_id: 1 } });
    await waitFor(() => expect(screen.getByLabelText("Contact")).toHaveValue("11"));
    expect(screen.getByLabelText("Deal")).toHaveValue("");
    expect(screen.getByLabelText(/When it happened/)).not.toHaveValue("");
    await user.click(screen.getByLabelText(/Call/));
    await user.type(screen.getByLabelText(/^What was said/), "Talked about rollout");
    await user.click(screen.getByRole("button", { name: "Log activity" }));
    await waitFor(() => expect(sent(calls)).toBeTruthy());
    expect(sent(calls)).toMatchObject({
      type: "call",
      description: "Talked about rollout",
      contact_id: 11,
      deal_id: null,
      follow_up_date: null,
    });
    expect(String(sent(calls).occurred_at)).toMatch(/Z$/);
  });

  it("sends a follow-up date when one is set", async () => {
    const { user, calls } = setup({ contact: { id: 11, name: "Jane Doe", organization_id: 1 } });
    await user.type(screen.getByLabelText(/^Description/), "Send pricing");
    await user.type(screen.getByLabelText(/Follow-up date/), "2026-12-09");
    await user.click(screen.getByRole("button", { name: "Log activity" }));
    await waitFor(() => expect(sent(calls)).toBeTruthy());
    expect(sent(calls).follow_up_date).toBe("2026-12-09");
  });

  it("opened from a deal: pre-fills the deal and lists that organization's contacts first", async () => {
    const { calls } = setup({ deal: { id: 31, name: "Renewal", organization_id: 2, organization_name: "Bluebird" } });
    await waitFor(() => expect(screen.getByLabelText("Deal")).toHaveValue("31"));
    const picker = screen.getByLabelText("Contact");
    const first = await within(picker).findByRole("group", { name: "At Bluebird" });
    expect(
      within(first)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Amy Chen"]);
    const groups = within(picker)
      .getAllByRole("group")
      .map((g) => g.getAttribute("label"));
    expect(groups).toEqual(["At Bluebird", "Other organizations"]);
    expect(calls.some((c) => c.url.includes("prefer_organization_id=2"))).toBe(true);
    // A contact at another organization can still be picked (Concern 11).
    expect(within(picker).getByRole("option", { name: "Jane Doe (Acme)" })).toBeInTheDocument();
  });
});
