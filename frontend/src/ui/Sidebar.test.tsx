import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithApp } from "../test/render";
import { Sidebar } from "./Sidebar";

describe("Sidebar", () => {
  it("shows the logo and the five sections in order", () => {
    renderWithApp(<Sidebar />);
    expect(screen.getByRole("link", { name: "Accountable home" })).toHaveTextContent("Accountable");
    const nav = screen.getByRole("navigation", { name: "Sections" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Dashboard", "Organizations", "Contacts", "Deals", "Pipeline"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/",
      "/organizations",
      "/contacts",
      "/deals",
      "/pipeline",
    ]);
  });

  it("marks the current page as active", () => {
    renderWithApp(<Sidebar />, { route: "/contacts" });
    const contacts = screen.getByRole("link", { name: "Contacts" });
    expect(contacts).toHaveClass("active");
    expect(contacts).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveClass("active");
  });

  it("keeps the section active on a record page", () => {
    renderWithApp(<Sidebar />, { route: "/deals/12" });
    expect(screen.getByRole("link", { name: "Deals" })).toHaveClass("active");
    expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveClass("active");
  });

  it("marks only the dashboard on the home page", () => {
    renderWithApp(<Sidebar />, { route: "/" });
    const active = screen.getAllByRole("link").filter((l) => l.classList.contains("active"));
    expect(active.map((l) => l.textContent)).toEqual(["Dashboard"]);
  });
});
