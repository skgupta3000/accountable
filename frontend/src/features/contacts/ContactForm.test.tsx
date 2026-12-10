import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { orgList } from "../../test/fixtures";
import { mockApi, renderWithApp } from "../../test/render";
import { ContactForm } from "./ContactForm";

const JANE = {
  id: 5,
  name: "Jane Doe",
  organization_id: 1,
  job_title: "CFO",
  email: "jane@acme.test",
  phone: null,
  status: "customer" as const,
};
const deal = (id: number, name: string, contact_id: number | null) => ({
  id,
  name,
  contact_id,
  organization_id: 1,
  stage: "new",
});

function setup(props: Partial<Parameters<typeof ContactForm>[0]> = {}) {
  const calls = mockApi({
    "GET /api/organizations": orgList,
    "GET /api/contacts/5": () => ({ ...JANE, deals: [deal(1, "Renewal", 5), deal(2, "Upgrade", 5)], timeline: [] }),
    "POST /api/contacts": (body) => ({ id: 9, ...(body as object) }),
    "PATCH /api/contacts/5": (body) => ({ ...JANE, ...(body as object) }),
  });
  renderWithApp(<ContactForm open onOpenChange={() => {}} {...props} />);
  return { calls, user: userEvent.setup() };
}
const sent = (calls: ReturnType<typeof mockApi>) =>
  calls.find((c) => c.method !== "GET")?.body as Record<string, unknown>;

describe("ContactForm", () => {
  it("needs a name and an organization", async () => {
    const { user, calls } = setup();
    expect(screen.getByText("Name").parentElement).toHaveTextContent("(required)");
    expect(screen.getByText("Organization").parentElement).toHaveTextContent("(required)");
    await user.click(screen.getByRole("button", { name: "Add contact" }));
    expect(await screen.findByText("Name is required.")).toBeInTheDocument();
    expect(screen.getByText("Organization is required.")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("checks the email format only when one is given", async () => {
    const { user, calls } = setup({ organizationId: 1 });
    await user.type(screen.getByLabelText(/^Name/), "Sam Lee");
    await user.type(screen.getByLabelText("Email"), "sam@acme");
    await user.click(screen.getByRole("button", { name: "Add contact" }));
    expect(await screen.findByText("Enter a valid email address, like name@company.com.")).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Email"));
    await user.click(screen.getByRole("button", { name: "Add contact" }));
    await waitFor(() => expect(sent(calls)).toBeTruthy());
    expect(sent(calls)).toEqual({
      name: "Sam Lee",
      organization_id: 1,
      job_title: null,
      email: null,
      phone: null,
      status: "lead",
    });
  });

  it("starts with the status of the tab it was opened from", () => {
    setup({ status: "qualified" });
    expect(screen.getByLabelText("Status")).toHaveValue("qualified");
  });

  it("warns which deals lose them as main contact when the organization changes", async () => {
    const { user, calls } = setup({ contact: JANE });
    await waitFor(() => expect(screen.getByLabelText(/^Organization/)).toHaveValue("1"));
    expect(screen.queryByRole("alert")).toBeNull();
    await user.selectOptions(screen.getByLabelText(/^Organization/), "2");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Moving Jane Doe to another organization removes them as main contact on 2 deals: Renewal, Upgrade.",
    );
    await user.selectOptions(screen.getByLabelText(/^Organization/), "1");
    expect(screen.queryByRole("alert")).toBeNull();
    await user.selectOptions(screen.getByLabelText(/^Organization/), "2");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(sent(calls)).toBeTruthy());
    expect(sent(calls)).toMatchObject({ organization_id: 2 });
  });
});
