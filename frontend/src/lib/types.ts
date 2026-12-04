// Record shapes as the API returns them. Money is integer cents; dates are "YYYY-MM-DD";
// timestamps are UTC ISO strings.

export type Stage = "new" | "qualified" | "proposal" | "negotiation" | "won" | "lost";
export type ContactStatus = "lead" | "qualified" | "customer";
export type ActivityType = "note" | "call" | "email" | "stage_change";

export type ListResponse<T> = { items: T[]; total: number; page: number; page_size: number };

export type Organization = {
  id: number;
  name: string;
  website: string | null;
  industry: string | null;
  notes: string | null;
  contact_count: number;
  deal_count: number;
  created_at: string;
  updated_at: string;
};

export type OrganizationRecord = Organization & { contacts: ContactSummary[]; deals: Deal[] };

export type ContactSummary = {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  status: ContactStatus;
};

export type Contact = ContactSummary & {
  organization_id: number;
  organization_name: string;
  created_at: string;
  updated_at: string;
};

export type ContactRecord = Contact & {
  organization: { id: number; name: string };
  deals: Deal[];
  timeline: Activity[];
};

export type ContactOption = {
  id: number;
  name: string;
  job_title: string | null;
  organization_id: number;
  organization_name: string;
};

export type Deal = {
  id: number;
  name: string;
  organization_id: number;
  organization_name: string;
  contact_id: number | null;
  contact_name: string | null;
  stage: Stage;
  furthest_stage: Stage;
  value: number;
  probability: number;
  expected: number;
  close_date: string | null;
  position: number;
  is_late: boolean;
  created_at: string;
  updated_at: string;
};

export type DealRecord = Deal & {
  organization: { id: number; name: string };
  contact: { id: number; name: string } | null;
  timeline: Activity[];
};

export type Activity = {
  id: number;
  type: ActivityType;
  description: string;
  contact_id: number | null;
  contact_name: string | null;
  deal_id: number | null;
  deal_name: string | null;
  occurred_at: string;
  follow_up_date: string | null;
  follow_up_done: boolean;
  from_stage: Stage | null;
  to_stage: Stage | null;
  overdue: boolean;
  editable: boolean;
};

export type DeleteImpact = {
  can_delete: boolean;
  message: string;
  contacts?: { id: number; name: string }[];
  deals?: { id: number; name: string }[];
};
