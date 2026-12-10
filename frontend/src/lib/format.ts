// Money and date formatting (R-BRAND-06, Concern 10). Plain dates ("2026-12-18") are
// read as local dates; timestamps are UTC and shown in local time.

import { differenceInCalendarDays, format, isValid, parseISO } from "date-fns";

/** US dollars from integer cents, without cents: "$12,500". Compact: "$1.2M", "$28K". */
export function money(cents: number, { compact = false }: { compact?: boolean } = {}): string {
  const dollars = Math.round(cents / 100);
  const sign = dollars < 0 ? "-" : "";
  const n = Math.abs(dollars);
  if (compact) {
    if (n >= 999_500) {
      const m = n / 1_000_000;
      const text = m >= 10 ? m.toFixed(1) : m.toFixed(2);
      return `${sign}$${text.replace(/\.?0+$/, "")}M`;
    }
    if (n >= 1_000) return `${sign}$${Math.round(n / 1_000)}K`;
  }
  return `${sign}$${n.toLocaleString("en-US")}`;
}

/** Dollars typed in a form ("12,500" or "$12,500.50") to cents. Null if it isn't a number. */
export function dollarsToCents(text: string): number | null {
  const cleaned = text.replace(/[$,\s]/g, "");
  if (cleaned === "" || !/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  return Math.round(parseFloat(cleaned) * 100);
}

export function centsToDollars(cents: number): string {
  const dollars = cents / 100;
  return Number.isInteger(dollars) ? String(dollars) : dollars.toFixed(2);
}

export function percent(n: number): string {
  return `${Math.round(n)}%`;
}

/** A plain "YYYY-MM-DD" date as a local Date at midnight. */
export function parseDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Today's local date as "YYYY-MM-DD". */
export function todayISO(now: Date = new Date()): string {
  return format(now, "yyyy-MM-dd");
}

/** "18 Dec", or "18 Dec 2027" in another year. */
export function shortDate(iso: string, now: Date = new Date()): string {
  const date = parseDate(iso);
  return format(date, date.getFullYear() === now.getFullYear() ? "d MMM" : "d MMM yyyy");
}

/** For pipeline cards: "18 Dec", or "10 Mar ’27" in another year. */
export function cardDate(iso: string, now: Date = new Date()): string {
  const date = parseDate(iso);
  return date.getFullYear() === now.getFullYear()
    ? format(date, "d MMM")
    : `${format(date, "d MMM")} ’${format(date, "yy")}`;
}

/** For tables: "18 Dec 2026". */
export function tableDate(iso: string | null): string {
  return iso ? format(parseDate(iso), "d MMM yyyy") : "";
}

/** A UTC timestamp in local time: "Today, 9:48 am", "Yesterday, 4:12 pm", "30 Nov, 3:05 pm". */
export function dateTime(timestamp: string, now: Date = new Date()): string {
  const date = parseISO(timestamp);
  if (!isValid(date)) return "";
  const time = format(date, "h:mm aaa");
  const days = differenceInCalendarDays(now, date);
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;
  const day = format(date, date.getFullYear() === now.getFullYear() ? "d MMM" : "d MMM yyyy");
  return `${day}, ${time}`;
}

/** "Wednesday 2 December 2026". */
export function longDate(date: Date = new Date()): string {
  return format(date, "EEEE d MMMM yyyy");
}

export function greeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return "Good morning.";
  if (hour < 18) return "Good afternoon.";
  return "Good evening.";
}

/** A timestamp for an <input type="datetime-local">, in local time. */
export function toDateTimeLocal(timestamp: string | Date): string {
  const date = typeof timestamp === "string" ? parseISO(timestamp) : timestamp;
  return format(date, "yyyy-MM-dd'T'HH:mm");
}

/** "Jane Doe" → "JD". */
export function initials(name: string | null | undefined): string {
  if (!name) return "";
  const parts = name.trim().split(/\s+/);
  const letters = parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0];
  return letters.toUpperCase();
}

/** "1 deal", "2 deals". */
export function countOf(n: number, one: string, many: string): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}
