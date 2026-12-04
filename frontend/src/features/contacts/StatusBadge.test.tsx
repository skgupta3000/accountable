import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { STATUS_STYLE, StatusBadge } from "./StatusBadge";

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("contact status badges", () => {
  it("are Marigold for leads, Cerulean for qualified, Sea Green for customers", () => {
    expect(STATUS_STYLE.lead.color).toBe("#FFC145");
    expect(STATUS_STYLE.qualified.color).toBe("#118AB2");
    expect(STATUS_STYLE.customer.color).toBe("#06D6A0");
  });

  it("have readable text (4.5:1 or better)", () => {
    for (const style of Object.values(STATUS_STYLE)) {
      expect(contrast(style.text, style.tint)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(style.text, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("show the label with a dot in the status color", () => {
    const { container } = render(<StatusBadge status="qualified" />);
    expect(screen.getByText("Qualified")).toBeInTheDocument();
    const dot = container.querySelector(".dot") as HTMLElement;
    expect(dot.style.background).toBe("rgb(17, 138, 178)");
  });
});
