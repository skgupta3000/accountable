// Every query key in one place, and which ones each change refreshes (R-UI-02).
import type { QueryClient, QueryKey } from "@tanstack/react-query";

export const keys = {
  organizations: ["organizations"] as const,
  organizationList: (params: object) => ["organizations", "list", params] as const,
  organization: (id: number) => ["organizations", "detail", id] as const,
  industries: ["organizations", "industries"] as const,

  contacts: ["contacts"] as const,
  contactList: (params: object) => ["contacts", "list", params] as const,
  contact: (id: number) => ["contacts", "detail", id] as const,
  contactOptions: (params: object) => ["contacts", "options", params] as const,

  deals: ["deals"] as const,
  dealList: (params: object) => ["deals", "list", params] as const,
  deal: (id: number) => ["deals", "detail", id] as const,

  activities: ["activities"] as const,
  pipeline: ["pipeline"] as const,
  dashboard: ["dashboard"] as const,
};

export type Change =
  | "organization"
  | "contact"
  | "deal"
  | "dealMove"
  | "activity"
  | "delete";

// Record pages show linked records (an organization page lists its deals, a deal page its
// contact's name, timelines show both), so most changes reach several areas.
export const affects: Record<Change, readonly QueryKey[]> = {
  organization: [keys.organizations, keys.contacts, keys.deals, keys.pipeline, keys.dashboard],
  contact: [keys.contacts, keys.organizations, keys.deals, keys.pipeline, keys.activities, keys.dashboard],
  deal: [keys.deals, keys.organizations, keys.contacts, keys.pipeline, keys.activities, keys.dashboard],
  dealMove: [keys.pipeline, keys.deals, keys.contacts, keys.organizations, keys.activities, keys.dashboard],
  activity: [keys.activities, keys.contacts, keys.deals, keys.dashboard],
  delete: [keys.organizations, keys.contacts, keys.deals, keys.pipeline, keys.activities, keys.dashboard],
};

export function refresh(client: QueryClient, change: Change): Promise<void> {
  return Promise.all(affects[change].map((queryKey) => client.invalidateQueries({ queryKey }))).then(() => undefined);
}
