import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError } from "../../lib/api";
import { money, percent, tableDate } from "../../lib/format";
import { ConfirmDelete } from "../../ui/ConfirmDelete";
import { NotFound } from "../../ui/NotFound";
import { Panel } from "../../ui/Panel";
import { RecordHeader } from "../../ui/RecordHeader";
import { Timeline } from "../activities/Timeline";
import { useDeal } from "./api";
import { DealForm } from "./DealForm";
import { LateBadge, StageBadge } from "./StageBadge";

/** A deal with its details and timeline (R-REC-03). */
export function DealPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const record = useDeal(id);
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const close = (open: boolean) => !open && setDialog(null);

  if (record.error instanceof ApiError && record.error.status === 404) return <NotFound what="deal" />;
  const deal = record.data;
  if (!deal) return <p className="muted">Loading…</p>;

  return (
    <>
      <RecordHeader
        section={{ to: "/deals", label: "Deals" }}
        title={deal.name}
        sub={<Link to={`/organizations/${deal.organization.id}`}>{deal.organization.name}</Link>}
        onEdit={() => setDialog("edit")}
        onDelete={() => setDialog("delete")}
      />
      <div className="record-grid">
        <div className="stack">
          <Panel title="Details">
            <dl className="details">
              <dt>Stage</dt>
              <dd>
                <StageBadge stage={deal.stage} />
              </dd>
              <dt>Value</dt>
              <dd className="mono" style={{ fontSize: 18, fontWeight: 600 }}>
                {money(deal.value)}
              </dd>
              <dt>Probability</dt>
              <dd className="mono">{percent(deal.probability)}</dd>
              <dt>Expected revenue</dt>
              <dd className="mono">{money(deal.expected)}</dd>
              <dt>Close date</dt>
              <dd>
                {deal.close_date ? (
                  <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                    <span className={`mono${deal.is_late ? " late-text" : ""}`}>{tableDate(deal.close_date)}</span>
                    {deal.is_late ? <LateBadge /> : null}
                  </span>
                ) : (
                  <span className="muted">Not set</span>
                )}
              </dd>
              <dt>Organization</dt>
              <dd>
                <Link to={`/organizations/${deal.organization.id}`}>{deal.organization.name}</Link>
              </dd>
              <dt>Main contact</dt>
              <dd>
                {deal.contact ? (
                  <Link to={`/contacts/${deal.contact.id}`}>{deal.contact.name}</Link>
                ) : (
                  <span className="muted">None</span>
                )}
              </dd>
            </dl>
          </Panel>
        </div>
        <div className="stack">
          <Timeline
            activities={deal.timeline}
            showing="deal"
            context={{
              deal: {
                id: deal.id,
                name: deal.name,
                organization_id: deal.organization_id,
                organization_name: deal.organization_name,
              },
              contact: deal.contact
                ? { id: deal.contact.id, name: deal.contact.name, organization_id: deal.organization_id }
                : undefined,
            }}
          />
        </div>
      </div>
      <DealForm open={dialog === "edit"} onOpenChange={close} deal={deal} />
      {dialog === "delete" ? (
        <ConfirmDelete
          kind="deal"
          id={deal.id}
          name={deal.name}
          open
          onOpenChange={close}
          onDeleted={() => navigate("/deals")}
        />
      ) : null}
    </>
  );
}
