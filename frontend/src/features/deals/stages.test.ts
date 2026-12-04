import { describe, expect, it } from "vitest";
import { isLate, OPEN_STAGES, STAGES, stageInfo, usualProbability } from "./stages";

describe("stages", () => {
  it("are in pipeline order", () => {
    expect(STAGES.map((s) => s.label)).toEqual(["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]);
    expect(OPEN_STAGES.map((s) => s.id)).toEqual(["new", "qualified", "proposal", "negotiation"]);
  });

  it("use the agreed colors (Concern 1)", () => {
    expect(STAGES.map((s) => s.color)).toEqual(["#06D6A0", "#FFC145", "#F78C6B", "#118AB2", "#073B4C", "#8A9EA5"]);
  });

  it("never use Raspberry, which means late or overdue", () => {
    for (const stage of STAGES) {
      expect([stage.color, stage.text, stage.tint].map((c) => c.toUpperCase())).not.toContain("#EF476F");
    }
  });

  it("have the usual probabilities", () => {
    expect(STAGES.map((s) => usualProbability(s.id))).toEqual([10, 25, 50, 75, 100, 0]);
    expect(stageInfo("negotiation").probability).toBe(75);
  });
});

describe("late deals", () => {
  const today = "2026-12-02";
  it("are open and past their close date", () => {
    expect(isLate("new", "2026-12-01", today)).toBe(true);
    expect(isLate("negotiation", "2026-11-30", today)).toBe(true);
  });

  it("aren't late on the close date itself, or with no date", () => {
    expect(isLate("proposal", "2026-12-02", today)).toBe(false);
    expect(isLate("proposal", null, today)).toBe(false);
  });

  it("are never Won or Lost", () => {
    expect(isLate("won", "2026-01-01", today)).toBe(false);
    expect(isLate("lost", "2026-01-01", today)).toBe(false);
  });
});
