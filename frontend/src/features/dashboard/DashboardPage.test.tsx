import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Activity } from "../../lib/types";
import { aDashboard, anActivity } from "../../test/records";
import { mockApi, renderWithApp } from "../../test/render";
import type { Dashboard } from "./api";
import { DashboardPage } from "./DashboardPage";

function setup(dashboard: Dashboard | Response = aDashboard(), saveActivity: () => unknown = () => anActivity()) {
  const calls = mockApi({
    "GET /api/dashboard": () => dashboard,
    "PATCH /api/activities/": saveActivity,
  });
  renderWithApp(<DashboardPage />);
  return { calls, user: userEvent.setup() };
}

const followUp = (id: number, extra: Partial<Activity> = {}) =>
  anActivity({ id, description: `Follow-up ${id}`, follow_up_date: "2026-12-20", ...extra });

describe("DashboardPage", () => {
  it("shows the key figures, with a link to the late deals", async () => {
    setup();
    const won = await screen.findByTestId("kpi-won");
    expect(won).toHaveTextContent("$20,000");
    expect(won).toHaveTextContent("$10,000 in November");
    expect(screen.getByTestId("kpi-open")).toHaveTextContent("$62,500");
    expect(screen.getByTestId("kpi-open")).toHaveTextContent("4 open deals");
    expect(screen.getByTestId("kpi-expected")).toHaveTextContent("$32,250");
    const late = screen.getByTestId("kpi-late");
    expect(within(late).getByRole("link")).toHaveAttribute("href", "/deals?late=true");
  });

  it("says when no deals are late", async () => {
    setup(aDashboard({ kpis: { ...aDashboard().kpis, late_count: 0 } }));
    expect(await screen.findByText("None past their close date")).toBeInTheDocument();
  });

  it("shows the funnel and the open pipeline by stage", async () => {
    setup();
    expect(await screen.findByText("25% of the value that entered the funnel was won.")).toBeInTheDocument();
    const table = screen.getByRole("columnheader", { name: "Expected" }).closest("table")!;
    const negotiation = within(table).getByText("Negotiation").closest("tr")!;
    expect(negotiation).toHaveTextContent("$30,000");
    expect(negotiation).toHaveTextContent("$24,000");
  });

  it("links recent activity to its deal, or to its contact when there is no deal", async () => {
    setup(
      aDashboard({
        recent_activity: [
          anActivity(),
          anActivity({ id: 32, description: "Met Jane", deal_id: null, deal_name: null }),
          anActivity({ id: 33, description: "A note", deal_id: null, contact_id: null, contact_name: null }),
        ],
      }),
    );
    const list = await screen.findByRole("list", { name: "Recent activity" });
    expect(within(list).getByRole("link", { name: "Acme renewal" })).toHaveAttribute("href", "/deals/21");
    expect(within(list).getByRole("link", { name: "Jane Doe" })).toHaveAttribute("href", "/contacts/11");
    expect(within(list).getByText("A note")).toBeInTheDocument();
  });

  it("says when nothing has happened yet", async () => {
    setup(aDashboard({ recent_activity: [], follow_ups: [] }));
    expect(await screen.findByText(/Nothing logged yet/)).toBeInTheDocument();
    expect(screen.getByText("No follow-ups due in the next two weeks.")).toBeInTheDocument();
  });

  it("counts overdue follow-ups and links each to its record", async () => {
    setup(
      aDashboard({
        follow_ups: [
          followUp(41, { overdue: true }),
          followUp(42, { deal_id: null, deal_name: null }),
          followUp(43, { contact_id: null, contact_name: null }),
        ],
      }),
    );
    expect(await screen.findByText("1 overdue, 2 in the next 2 weeks")).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Follow-ups" });
    const [overdue, contactOnly, dealOnly] = within(list).getAllByRole("listitem");
    expect(overdue).toHaveTextContent("Overdue · 20 Dec");
    expect(within(overdue).getByRole("link", { name: "Acme renewal" })).toBeInTheDocument();
    expect(within(contactOnly).getByRole("link", { name: "Jane Doe" })).toHaveAttribute("href", "/contacts/11");
    expect(within(dealOnly).getByRole("link", { name: "Acme renewal" })).toHaveAttribute("href", "/deals/21");
  });

  it("marks a follow-up done", async () => {
    const { user, calls } = setup(aDashboard({ follow_ups: [followUp(41)] }));
    const box = await screen.findByRole("checkbox", { name: "Follow-up done: Follow-up 41" });
    await user.click(box);
    expect(box).toBeChecked();
    await waitFor(() =>
      expect(calls).toContainEqual({ method: "PATCH", url: "/api/activities/41", body: { follow_up_done: true } }),
    );
  });

  it("unticks a follow-up again when saving fails", async () => {
    const { user } = setup(
      aDashboard({ follow_ups: [followUp(41)] }),
      () => new Response(JSON.stringify({ detail: "Nope" }), { status: 500 }),
    );
    const box = await screen.findByRole("checkbox", { name: "Follow-up done: Follow-up 41" });
    await user.click(box);
    await waitFor(() => expect(box).not.toBeChecked());
  });

  it("shows the first six follow-ups, with a button for the rest", async () => {
    const { user } = setup(aDashboard({ follow_ups: [41, 42, 43, 44, 45, 46, 47].map((id) => followUp(id)) }));
    const list = await screen.findByRole("list", { name: "Follow-ups" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(6);
    await user.click(screen.getByRole("button", { name: "Show 1 more follow-up" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(7);
    await user.click(screen.getByRole("button", { name: "Show fewer" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(6);
  });

  it("says when the dashboard can't be loaded", async () => {
    setup(new Response(JSON.stringify({ detail: "Down" }), { status: 500 }));
    expect(await screen.findByText(/couldn't be loaded/)).toBeInTheDocument();
  });

  it("opens the new deal form", async () => {
    const { user } = setup();
    await screen.findByTestId("kpi-won");
    await user.click(screen.getByRole("button", { name: "New deal" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});
