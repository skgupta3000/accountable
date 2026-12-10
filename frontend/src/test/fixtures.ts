// Small data sets the form tests share.
export const ORGS = [
  {
    id: 1,
    name: "Acme",
    website: null,
    industry: null,
    notes: null,
    contact_count: 2,
    deal_count: 2,
    created_at: "",
    updated_at: "",
  },
  {
    id: 2,
    name: "Bluebird",
    website: null,
    industry: null,
    notes: null,
    contact_count: 1,
    deal_count: 0,
    created_at: "",
    updated_at: "",
  },
];
export const PEOPLE = [
  { id: 11, name: "Jane Doe", job_title: "CFO", organization_id: 1, organization_name: "Acme" },
  { id: 12, name: "Bob Ray", job_title: null, organization_id: 1, organization_name: "Acme" },
  { id: 21, name: "Amy Chen", job_title: "Buyer", organization_id: 2, organization_name: "Bluebird" },
];
export const orgList = () => ({ items: ORGS, total: ORGS.length, page: 1, page_size: 200 });

/** GET /api/contacts/options, honouring organization_id and prefer_organization_id like the API. */
export function contactOptions(_body: unknown, url: URL) {
  const only = Number(url.searchParams.get("organization_id")) || null;
  const prefer = Number(url.searchParams.get("prefer_organization_id")) || null;
  const q = (url.searchParams.get("q") ?? "").toLowerCase();
  return PEOPLE.filter((p) => (!only || p.organization_id === only) && p.name.toLowerCase().includes(q)).sort(
    (a, b) =>
      Number(b.organization_id === prefer) - Number(a.organization_id === prefer) || a.name.localeCompare(b.name),
  );
}
