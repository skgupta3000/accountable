import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { listOf, anOrganization } from "../../test/records";
import { mockApi, renderWithApp } from "../../test/render";
import { OrganizationsPage } from "./OrganizationsPage";

const ACME = anOrganization({ contact_count: 2, deal_count: 3 });
const BLUEBIRD = anOrganization({ id: 2, name: "Bluebird", website: null, industry: null });

function setup(rows = [ACME, BLUEBIRD], route = "/organizations") {
  const calls = mockApi({
    "GET /api/organizations/industries": () => ["Retail", "Software"],
    "GET /api/organizations/2/delete-impact": () => ({ can_delete: true, message: "Nothing else is deleted." }),
    "GET /api/organizations": () => listOf(rows),
    "POST /api/organizations": (body) => anOrganization({ id: 3, ...(body as object) }),
    "PATCH /api/organizations/1": (body) => ({ ...ACME, ...(body as object) }),
    "DELETE /api/organizations/2": () => undefined,
  });
  renderWithApp(<OrganizationsPage />, { route });
  return { calls, user: userEvent.setup() };
}
const sent = (calls: ReturnType<typeof mockApi>, method: string) => calls.find((c) => c.method === method)?.body;

describe("OrganizationsPage", () => {
  it("lists organizations with their website, counts and a link to each one", async () => {
    const { user } = setup();
    const row = (await screen.findByText("Acme")).closest("tr")!;
    expect(within(row).getByRole("link", { name: "acme.test" })).toHaveAttribute("href", "https://www.acme.test");
    expect(row).toHaveTextContent("Retail");
    expect(row).toHaveTextContent("23");
    await user.click(screen.getByText("Bluebird"));
    expect(screen.getByTestId("location")).toHaveTextContent("/organizations/2");
  });

  it("says when there are none yet", async () => {
    setup([]);
    expect(await screen.findByText("No organizations yet.")).toBeInTheDocument();
  });

  it("says when nothing matches a search", async () => {
    setup([], "/organizations?q=zebra");
    expect(await screen.findByText("No organizations match your search.")).toBeInTheDocument();
  });

  it("adds an organization, starting in the Name box and leaving empty fields out", async () => {
    const { user, calls } = setup();
    await user.click(screen.getByRole("button", { name: "New organization" }));
    const dialog = await screen.findByRole("dialog", { name: "New organization" });
    await waitFor(() => expect(within(dialog).getByLabelText(/^Name/)).toHaveFocus());
    await user.click(within(dialog).getByRole("button", { name: "Add organization" }));
    expect(await within(dialog).findByText("Name is required.")).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText(/^Name/), "Cobalt Works");
    await user.type(within(dialog).getByLabelText("Industry"), "Manufacturing");
    await user.click(within(dialog).getByRole("button", { name: "Add organization" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent(calls, "POST")).toEqual({
      name: "Cobalt Works",
      website: null,
      industry: "Manufacturing",
      notes: null,
    });
  });

  it("edits an organization from its row menu", async () => {
    const { user, calls } = setup();
    await screen.findByText("Acme");
    await user.click(screen.getByRole("button", { name: "Actions for Acme" }));
    await user.click(await screen.findByRole("menuitem", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit organization" });
    expect(within(dialog).getByLabelText(/^Name/)).toHaveValue("Acme");
    expect(within(dialog).getByLabelText("Website")).toHaveValue("https://www.acme.test");
    await user.type(within(dialog).getByLabelText("Notes"), "Pays on time");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(sent(calls, "PATCH")).toMatchObject({ name: "Acme", notes: "Pays on time" }));
  });

  it("shows why a save failed, and keeps the form open", async () => {
    const { user } = setup();
    mockApi({
      "GET /api/organizations/industries": () => [],
      "GET /api/organizations": () => listOf([ACME]),
      "POST /api/organizations": () =>
        new Response(JSON.stringify({ detail: "An organization called Acme already exists." }), { status: 409 }),
    });
    await user.click(screen.getByRole("button", { name: "New organization" }));
    const dialog = await screen.findByRole("dialog", { name: "New organization" });
    await user.type(within(dialog).getByLabelText(/^Name/), "Acme");
    await user.click(within(dialog).getByRole("button", { name: "Add organization" }));
    expect(await within(dialog).findByText("An organization called Acme already exists.")).toBeInTheDocument();
  });

  it("deletes an organization from its row menu after asking", async () => {
    const { user, calls } = setup();
    await screen.findByText("Bluebird");
    await user.click(screen.getByRole("button", { name: "Actions for Bluebird" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Bluebird?" });
    await user.click(await within(dialog).findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE")).toBe(true));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
