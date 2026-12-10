import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { contactOptions, orgList } from "../../test/fixtures";
import { mockApi, renderWithApp } from "../../test/render";
import { DealForm } from "./DealForm";

function setup(props: Partial<Parameters<typeof DealForm>[0]> = {}) {
  const calls = mockApi({
    "GET /api/organizations": orgList,
    "GET /api/contacts/options": contactOptions,
    "POST /api/deals": (body) => ({ id: 99, ...(body as object) }),
    "PATCH /api/deals/": (body) => ({ id: 5, ...(body as object) }),
  });
  renderWithApp(<DealForm open onOpenChange={() => {}} {...props} />);
  return { calls, user: userEvent.setup() };
}
const field = (name: RegExp | string) => screen.getByLabelText(name);
const sent = (calls: ReturnType<typeof mockApi>) =>
  calls.find((c) => c.method !== "GET")?.body as Record<string, unknown>;

describe("DealForm", () => {
  it("marks the required fields and explains what's missing in plain words", async () => {
    const { user, calls } = setup();
    for (const label of ["Name", "Organization", "Value (US dollars)"]) {
      expect(screen.getByText(label).parentElement).toHaveTextContent("(required)");
    }
    await user.click(screen.getByRole("button", { name: "Add deal" }));
    expect(await screen.findByText("Name is required.")).toBeInTheDocument();
    expect(screen.getByText("Organization is required.")).toBeInTheDocument();
    expect(screen.getByText("Value is required.")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("says when the value isn't in dollars", async () => {
    const { user } = setup();
    await user.type(field(/Value/), "lots");
    await user.click(screen.getByRole("button", { name: "Add deal" }));
    expect(await screen.findByText("Enter the value in dollars, like 12,500.")).toBeInTheDocument();
  });

  it("narrows contacts to the chosen organization and clears one who doesn't work there", async () => {
    const { user, calls } = setup();
    const contact = field("Main contact") as HTMLSelectElement;
    expect(contact).toBeDisabled();
    await screen.findByRole("option", { name: "Acme" });
    await user.selectOptions(field(/^Organization/), "1");
    await within(contact).findByRole("option", { name: "Jane Doe, CFO" });
    expect(
      within(contact)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["No main contact", "Bob Ray", "Jane Doe, CFO"]);
    expect(calls.some((c) => c.url.includes("organization_id=1"))).toBe(true);
    await user.selectOptions(contact, "11");
    expect(contact.value).toBe("11");

    await user.selectOptions(field(/^Organization/), "2");
    expect(contact.value).toBe("");
    await within(contact).findByRole("option", { name: "Amy Chen, Buyer" });
    expect(within(contact).queryByRole("option", { name: /Jane/ })).toBeNull();
  });

  it("fills in the usual probability when the stage changes, and keeps a typed one", async () => {
    const { user, calls } = setup({ organizationId: 1 });
    expect(field(/Probability/)).toHaveValue("10");
    await user.selectOptions(field("Stage"), "proposal");
    expect(field(/Probability/)).toHaveValue("50");
    await user.selectOptions(field("Stage"), "negotiation");
    expect(field(/Probability/)).toHaveValue("75");
    await user.clear(field(/Probability/));
    await user.type(field(/Probability/), "60");
    await user.type(field(/^Name/), "Renewal");
    await user.type(field(/Value/), "12,500");
    await user.click(screen.getByRole("button", { name: "Add deal" }));
    await waitFor(() => expect(sent(calls)).toBeTruthy());
    expect(sent(calls)).toMatchObject({ name: "Renewal", organization_id: 1, stage: "negotiation", probability: 60 });
  });

  it("takes the value in dollars and sends cents", async () => {
    const { user, calls } = setup({ organizationId: 1 });
    await user.type(field(/^Name/), "Big one");
    await user.type(field(/Value/), "$12,500.50");
    await user.click(screen.getByRole("button", { name: "Add deal" }));
    await waitFor(() => expect(sent(calls)).toBeTruthy());
    expect(sent(calls).value).toBe(1_250_050);
  });

  it("starts at the column's stage when added from the pipeline", () => {
    setup({ stage: "qualified" });
    expect(field("Stage")).toHaveValue("qualified");
    expect(field(/Probability/)).toHaveValue("25");
  });

  it("edits a deal, showing its value in dollars and its contact", async () => {
    const deal = {
      id: 5,
      name: "Renewal",
      organization_id: 1,
      contact_id: 11,
      stage: "proposal" as const,
      value: 1_250_000,
      probability: 40,
      close_date: "2027-01-10",
    };
    const { user, calls } = setup({ deal });
    expect(field(/Value/)).toHaveValue("12500");
    expect(field(/Probability/)).toHaveValue("40");
    await waitFor(() => expect(field("Main contact")).toHaveValue("11"));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(sent(calls)).toBeTruthy());
    expect(calls.find((c) => c.method === "PATCH")?.url).toBe("/api/deals/5");
    expect(sent(calls)).toMatchObject({ value: 1_250_000, probability: 40, contact_id: 11, close_date: "2027-01-10" });
  });

  it("shows the server's message if saving is refused", async () => {
    mockApi({
      "GET /api/organizations": orgList,
      "GET /api/contacts/options": contactOptions,
      "POST /api/deals": () =>
        new Response(JSON.stringify({ detail: "The main contact must work at the deal's organization." }), {
          status: 400,
        }),
    });
    renderWithApp(<DealForm open onOpenChange={() => {}} organizationId={1} />);
    const user = userEvent.setup();
    await user.type(field(/^Name/), "X");
    await user.type(field(/Value/), "5");
    await user.click(screen.getByRole("button", { name: "Add deal" }));
    expect(await screen.findByText("The main contact must work at the deal's organization.")).toBeInTheDocument();
  });
});
