// Records as the API returns them, for page tests. Each builder takes only the fields a test cares about.
import type { Dashboard } from "../features/dashboard/api";
import type {
  Activity,
  Contact,
  ContactRecord,
  Deal,
  DealRecord,
  ListResponse,
  Organization,
  OrganizationRecord,
} from "../lib/types";

export const listOf = <T>(items: T[]): ListResponse<T> => ({ items, total: items.length, page: 1, page_size: 50 });

export const anOrganization = (extra: Partial<Organization> = {}): Organization => ({
  id: 1,
  name: "Acme",
  website: "https://www.acme.test",
  industry: "Retail",
  notes: null,
  contact_count: 0,
  deal_count: 0,
  created_at: "2026-01-05T10:00:00Z",
  updated_at: "2026-01-05T10:00:00Z",
  ...extra,
});

export const aContact = (extra: Partial<Contact> = {}): Contact => ({
  id: 11,
  name: "Jane Doe",
  email: "jane@acme.test",
  phone: "+1 (555) 010-0001",
  job_title: "CFO",
  status: "customer",
  organization_id: 1,
  organization_name: "Acme",
  created_at: "2026-01-05T10:00:00Z",
  updated_at: "2026-01-05T10:00:00Z",
  ...extra,
});

export const aDeal = (extra: Partial<Deal> = {}): Deal => ({
  id: 21,
  name: "Acme renewal",
  organization_id: 1,
  organization_name: "Acme",
  contact_id: 11,
  contact_name: "Jane Doe",
  stage: "proposal",
  furthest_stage: "proposal",
  value: 1_250_000,
  probability: 50,
  expected: 625_000,
  close_date: "2027-01-15",
  position: 1,
  is_late: false,
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
  ...extra,
});

export const anActivity = (extra: Partial<Activity> = {}): Activity => ({
  id: 31,
  type: "call",
  description: "Talked about the renewal",
  contact_id: 11,
  contact_name: "Jane Doe",
  deal_id: 21,
  deal_name: "Acme renewal",
  occurred_at: "2026-12-01T15:00:00Z",
  follow_up_date: null,
  follow_up_done: false,
  from_stage: null,
  to_stage: null,
  overdue: false,
  editable: true,
  ...extra,
});

export const anOrganizationRecord = (extra: Partial<OrganizationRecord> = {}): OrganizationRecord => ({
  ...anOrganization({ contact_count: 1, deal_count: 2 }),
  contacts: [aContact()],
  deals: [aDeal(), aDeal({ id: 22, name: "Acme pilot", stage: "won", value: 400_000, contact_id: null })],
  ...extra,
});

export const aContactRecord = (extra: Partial<ContactRecord> = {}): ContactRecord => ({
  ...aContact(),
  organization: { id: 1, name: "Acme" },
  deals: [aDeal()],
  timeline: [anActivity()],
  ...extra,
});

export const aDealRecord = (extra: Partial<DealRecord> = {}): DealRecord => ({
  ...aDeal(),
  organization: { id: 1, name: "Acme" },
  contact: { id: 11, name: "Jane Doe" },
  timeline: [anActivity()],
  ...extra,
});

const months = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"]
  .concat(["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"])
  .map((m, i) => ({ month: `${m}-01`, won_count: i % 3, won_value: (i % 3) * 1_000_000 }));

export const aDashboard = (extra: Partial<Dashboard> = {}): Dashboard => ({
  today: "2026-12-02",
  monthly: months,
  pipeline: {
    stages: [
      { stage: "new", count: 2, value: 2_000_000, expected: 200_000 },
      { stage: "qualified", count: 0, value: 0, expected: 0 },
      { stage: "proposal", count: 1, value: 1_250_000, expected: 625_000 },
      { stage: "negotiation", count: 1, value: 3_000_000, expected: 2_400_000 },
    ],
    count: 4,
    value: 6_250_000,
    expected: 3_225_000,
  },
  funnel: {
    stages: [
      { stage: "new", count: 10, value: 10_000_000 },
      { stage: "qualified", count: 6, value: 6_000_000 },
      { stage: "proposal", count: 4, value: 4_000_000 },
      { stage: "negotiation", count: 3, value: 3_000_000 },
      { stage: "won", count: 2, value: 2_500_000 },
    ],
    won_share: 0.25,
  },
  kpis: {
    won_this_month: 2_000_000,
    won_last_month: 1_000_000,
    open_value: 6_250_000,
    open_count: 4,
    expected: 3_225_000,
    win_rate: 0.4,
    late_count: 1,
  },
  recent_activity: [anActivity()],
  follow_ups: [],
  ...extra,
});
