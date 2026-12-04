import { describe, expect, it } from "vitest";
import {
  cardDate,
  centsToDollars,
  dateTime,
  dollarsToCents,
  greeting,
  initials,
  longDate,
  money,
  parseDate,
  shortDate,
  tableDate,
  todayISO,
} from "./format";

// Vitest runs in New York time (see vite.config.ts), so "local" is tested for real.
const NOW = new Date(2026, 11, 2, 10, 30); // Wednesday 2 December 2026, 10:30 local

describe("money", () => {
  it("shows US dollars with thousands separators and no cents", () => {
    expect(money(1_250_000)).toBe("$12,500");
    expect(money(135_050_000)).toBe("$1,350,500");
    expect(money(1_250_049)).toBe("$12,500");
    expect(money(1_250_050)).toBe("$12,501");
  });

  it("shows zero", () => {
    expect(money(0)).toBe("$0");
    expect(money(0, { compact: true })).toBe("$0");
  });

  it("has a compact form for charts and totals", () => {
    expect(money(120_000_000, { compact: true })).toBe("$1.2M");
    expect(money(248_000_000, { compact: true })).toBe("$2.48M");
    expect(money(100_000_000, { compact: true })).toBe("$1M");
    expect(money(2_840_000, { compact: true })).toBe("$28K");
    expect(money(86_600_000, { compact: true })).toBe("$866K");
    expect(money(99_960_000, { compact: true })).toBe("$1M");
    expect(money(95_000, { compact: true })).toBe("$950");
    expect(money(1_250_000_000, { compact: true })).toBe("$12.5M");
  });
});

describe("dollars typed in forms", () => {
  it("reads dollars into cents", () => {
    expect(dollarsToCents("12500")).toBe(1_250_000);
    expect(dollarsToCents("$12,500.50")).toBe(1_250_050);
    expect(dollarsToCents(" 0 ")).toBe(0);
    expect(dollarsToCents("")).toBeNull();
    expect(dollarsToCents("twelve")).toBeNull();
    expect(dollarsToCents("-5")).toBeNull();
    expect(dollarsToCents("1.234")).toBeNull();
  });

  it("shows cents as dollars for editing", () => {
    expect(centsToDollars(1_250_000)).toBe("12500");
    expect(centsToDollars(1_250_050)).toBe("12500.50");
  });
});

describe("dates", () => {
  it("reads plain dates as local dates, not UTC", () => {
    const date = parseDate("2026-12-01");
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 11, 1]);
  });

  it("works out today in the local time zone", () => {
    // 03:00 UTC on 1 December is still 30 November in New York.
    expect(todayISO(new Date(Date.UTC(2026, 11, 1, 3, 0)))).toBe("2026-11-30");
    expect(todayISO(new Date(Date.UTC(2026, 11, 1, 5, 30)))).toBe("2026-12-01");
  });

  it("shows short dates, with the year only when it isn't this year", () => {
    expect(shortDate("2026-12-18", NOW)).toBe("18 Dec");
    expect(shortDate("2027-01-05", NOW)).toBe("5 Jan 2027");
    expect(tableDate("2026-12-18")).toBe("18 Dec 2026");
    expect(tableDate(null)).toBe("");
  });

  it("shows card dates with a short year", () => {
    expect(cardDate("2026-12-18", NOW)).toBe("18 Dec");
    expect(cardDate("2027-03-10", NOW)).toBe("10 Mar ’27");
  });

  it("shows timestamps in local time, relative to today", () => {
    expect(dateTime("2026-12-02T14:48:00Z", NOW)).toBe("Today, 9:48 am");
    expect(dateTime("2026-12-01T21:12:00Z", NOW)).toBe("Yesterday, 4:12 pm");
    expect(dateTime("2026-11-30T20:05:00Z", NOW)).toBe("30 Nov, 3:05 pm");
    // 02:00 UTC on 2 December was still 1 December in New York.
    expect(dateTime("2026-12-02T02:00:00Z", NOW)).toBe("Yesterday, 9:00 pm");
    expect(dateTime("2025-11-30T20:05:00Z", NOW)).toBe("30 Nov 2025, 3:05 pm");
  });

  it("writes the dashboard date and greeting", () => {
    expect(longDate(NOW)).toBe("Wednesday 2 December 2026");
    expect(greeting(NOW)).toBe("Good morning.");
    expect(greeting(new Date(2026, 11, 2, 14))).toBe("Good afternoon.");
    expect(greeting(new Date(2026, 11, 2, 19))).toBe("Good evening.");
  });
});

describe("initials", () => {
  it("takes the first and last name", () => {
    expect(initials("Jane Doe")).toBe("JD");
    expect(initials("Mary Ann Smith")).toBe("MS");
    expect(initials("Cher")).toBe("CH");
    expect(initials(null)).toBe("");
  });
});
