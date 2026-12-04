import { describe, expect, it } from "vitest";
import { monthLabel, niceTicks } from "./charts";

describe("chart helpers", () => {
  it("makes round axis ticks", () => {
    expect(niceTicks(33_390_000)).toEqual([0, 10_000_000, 20_000_000, 30_000_000, 40_000_000]);
    expect(niceTicks(8)).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(3)).toEqual([0, 1, 2, 3]);
    expect(niceTicks(0)).toEqual([0, 1]);
  });
  it("marks the current month as to date", () => {
    expect(monthLabel("2026-12-01", true)).toBe("Dec*");
    expect(monthLabel("2026-11-01", false)).toBe("Nov");
  });
});
