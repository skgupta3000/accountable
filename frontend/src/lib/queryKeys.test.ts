import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { affects, keys, refresh } from "./queryKeys";

const has = (change: keyof typeof affects, key: readonly unknown[]) =>
  affects[change].some((k) => JSON.stringify(k) === JSON.stringify(key));

describe("which queries each change refreshes", () => {
  it("a deal move refreshes the board, the deals list and the dashboard", () => {
    expect(has("dealMove", keys.pipeline)).toBe(true);
    expect(has("dealMove", keys.deals)).toBe(true);
    expect(has("dealMove", keys.dashboard)).toBe(true);
    // and the timelines that show the stage change
    expect(has("dealMove", keys.activities)).toBe(true);
    expect(has("dealMove", keys.contacts)).toBe(true);
  });

  it("a new activity or follow-up refreshes timelines and the dashboard", () => {
    for (const key of [keys.activities, keys.contacts, keys.deals, keys.dashboard]) {
      expect(has("activity", key)).toBe(true);
    }
    expect(has("activity", keys.pipeline)).toBe(false);
  });

  it("a deal edit refreshes the board and the organization's counts", () => {
    for (const key of [keys.deals, keys.pipeline, keys.dashboard, keys.organizations, keys.contacts]) {
      expect(has("deal", key)).toBe(true);
    }
  });

  it("a contact edit refreshes deals, since their main contact may be cleared (Concern 6)", () => {
    expect(has("contact", keys.deals)).toBe(true);
    expect(has("contact", keys.pipeline)).toBe(true);
    expect(has("contact", keys.organizations)).toBe(true);
  });

  it("a delete refreshes everything", () => {
    for (const key of [keys.organizations, keys.contacts, keys.deals, keys.pipeline, keys.activities, keys.dashboard]) {
      expect(has("delete", key)).toBe(true);
    }
  });

  it("detail and list keys sit under their area, so one refresh covers both", () => {
    expect(keys.deal(4).slice(0, 1)).toEqual(keys.deals);
    expect(keys.dealList({ q: "a" }).slice(0, 1)).toEqual(keys.deals);
    expect(keys.contactOptions({}).slice(0, 1)).toEqual(keys.contacts);
  });

  it("marks the affected queries stale", async () => {
    const client = new QueryClient();
    client.setQueryData(keys.pipeline, { columns: [] });
    client.setQueryData(keys.dealList({ page: 1 }), { items: [] });
    client.setQueryData(keys.industries, []);
    await refresh(client, "dealMove");
    expect(client.getQueryState(keys.pipeline)?.isInvalidated).toBe(true);
    expect(client.getQueryState(keys.dealList({ page: 1 }))?.isInvalidated).toBe(true);
    expect(client.getQueryState(keys.industries)?.isInvalidated).toBe(true); // under organizations
  });
});
