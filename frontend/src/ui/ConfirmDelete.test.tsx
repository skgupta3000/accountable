import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { mockApi, renderWithApp } from "../test/render";
import { ConfirmDelete } from "./ConfirmDelete";

describe("ConfirmDelete", () => {
  it("names the record, shows what will happen and deletes", async () => {
    const calls = mockApi({
      "GET /api/contacts/7/delete-impact": () => ({
        can_delete: true,
        message: "2 deals will lose their main contact. 5 activities will be deleted. 1 activity stays on its deal.",
      }),
      "DELETE /api/contacts/7": () => undefined,
    });
    const onDeleted = vi.fn();
    const onOpenChange = vi.fn();
    renderWithApp(
      <ConfirmDelete kind="contact" id={7} name="Jane Doe" open onOpenChange={onOpenChange} onDeleted={onDeleted} />,
    );
    expect(screen.getByRole("dialog", { name: "Delete Jane Doe?" })).toBeInTheDocument();
    expect(await screen.findByText(/2 deals will lose their main contact/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(calls.some((c) => c.method === "DELETE" && c.url === "/api/contacts/7")).toBe(true);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("has no Delete button for an organization that can't be deleted, and lists what's linked", async () => {
    mockApi({
      "GET /api/organizations/3/delete-impact": () => ({
        can_delete: false,
        message: "Acme can't be deleted while it has 1 contact and 1 deal. Move or delete them first.",
        contacts: [{ id: 11, name: "Jane Doe" }],
        deals: [{ id: 21, name: "Renewal" }],
      }),
    });
    renderWithApp(<ConfirmDelete kind="organization" id={3} name="Acme" open onOpenChange={() => {}} />);
    expect(await screen.findByText(/Move or delete them first/)).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Acme can't be deleted" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Jane Doe" })).toHaveAttribute("href", "/contacts/11");
    expect(screen.getByRole("link", { name: "Renewal" })).toHaveAttribute("href", "/deals/21");
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("shows the server's message if the delete fails", async () => {
    mockApi({
      "GET /api/deals/4/delete-impact": () => ({ can_delete: true, message: "Nothing else is affected." }),
      "DELETE /api/deals/4": () =>
        new Response(JSON.stringify({ detail: "That deal doesn't exist. It may have been deleted." }), { status: 404 }),
    });
    renderWithApp(<ConfirmDelete kind="deal" id={4} name="Renewal" open onOpenChange={() => {}} />);
    await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
    expect(await screen.findByText("That deal doesn't exist. It may have been deleted.")).toBeInTheDocument();
  });
});
