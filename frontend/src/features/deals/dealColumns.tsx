import { Link } from "react-router";
import { money, percent, tableDate } from "../../lib/format";
import type { Deal } from "../../lib/types";
import type { Column } from "../../ui/DataTable";
import { LateBadge, StageBadge } from "./StageBadge";

const stop = (e: React.MouseEvent) => e.stopPropagation();

/** Deals table columns (R-TBL-05). Also used on organization and contact pages. */
export const DEAL_COLUMNS: Column<Deal>[] = [
  {
    id: "name",
    header: "Name",
    sort: "name",
    className: "name",
    cell: (d) => (
      <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
        {d.name}
        {d.is_late ? <LateBadge /> : null}
      </span>
    ),
  },
  {
    id: "organization",
    header: "Organization",
    sort: "organization",
    cell: (d) => (
      <Link to={`/organizations/${d.organization_id}`} onClick={stop}>
        {d.organization_name}
      </Link>
    ),
  },
  {
    id: "contact",
    header: "Contact",
    sort: "contact",
    cell: (d) =>
      d.contact_id ? (
        <Link to={`/contacts/${d.contact_id}`} onClick={stop}>
          {d.contact_name}
        </Link>
      ) : (
        <span className="muted">None</span>
      ),
  },
  { id: "stage", header: "Stage", sort: "stage", cell: (d) => <StageBadge stage={d.stage} /> },
  { id: "value", header: "Value", sort: "value", align: "right", className: "mono", cell: (d) => money(d.value) },
  {
    id: "probability",
    header: "Probability",
    sort: "probability",
    align: "right",
    className: "mono",
    cell: (d) => percent(d.probability),
  },
  {
    id: "expected",
    header: "Expected",
    sort: "expected",
    align: "right",
    className: "mono",
    cell: (d) => money(d.expected),
  },
  {
    id: "close_date",
    header: "Close date",
    sort: "close_date",
    className: "mono",
    cell: (d) => <span className={d.is_late ? "late-text" : undefined}>{tableDate(d.close_date)}</span>,
  },
];
