import { Plus } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError } from "../../lib/api";
import { money } from "../../lib/format";
import { Button } from "../../ui/Button";
import { ConfirmDelete } from "../../ui/ConfirmDelete";
import { EmptyState } from "../../ui/EmptyState";
import { NotFound } from "../../ui/NotFound";
import { Panel } from "../../ui/Panel";
import { RecordHeader } from "../../ui/RecordHeader";
import { ContactForm } from "../contacts/ContactForm";
import { StatusBadge } from "../contacts/StatusBadge";
import { DealForm } from "../deals/DealForm";
import { LateBadge, StageBadge } from "../deals/StageBadge";
import { useOrganization } from "./api";
import { OrganizationForm } from "./OrganizationForm";

/** An organization with its contacts and deals (R-REC-01). */
export function OrganizationPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const record = useOrganization(id);
  const [dialog, setDialog] = useState<"edit" | "delete" | "contact" | "deal" | null>(null);
  const close = (open: boolean) => !open && setDialog(null);

  if (record.error instanceof ApiError && record.error.status === 404) return <NotFound what="organization" />;
  const org = record.data;
  if (!org) return <RecordHeaderSkeleton />;
  const openValue = org.deals
    .filter((d) => d.stage !== "won" && d.stage !== "lost")
    .reduce((sum, d) => sum + d.value, 0);

  return (
    <>
      <RecordHeader
        section={{ to: "/organizations", label: "Organizations" }}
        title={org.name}
        sub={org.industry ?? undefined}
        onEdit={() => setDialog("edit")}
        onDelete={() => setDialog("delete")}
      />
      <div className="record-grid">
        <div className="stack">
          <Panel title="Details">
            <dl className="details">
              <dt>Industry</dt>
              <dd>{org.industry ?? <span className="muted">Not set</span>}</dd>
              <dt>Website</dt>
              <dd>
                {org.website ? (
                  <a href={org.website} target="_blank" rel="noreferrer">
                    {org.website.replace(/^https?:\/\/(www\.)?/, "")}
                  </a>
                ) : (
                  <span className="muted">Not set</span>
                )}
              </dd>
              <dt>Contacts</dt>
              <dd className="mono">{org.contact_count}</dd>
              <dt>Deals</dt>
              <dd className="mono">{org.deal_count}</dd>
              <dt>Open value</dt>
              <dd className="mono">{money(openValue)}</dd>
              <dt>Notes</dt>
              <dd style={{ whiteSpace: "pre-wrap" }}>{org.notes ?? <span className="muted">None</span>}</dd>
            </dl>
          </Panel>
        </div>
        <div className="stack">
          <Panel
            title="Contacts"
            meta={
              <Button size="small" icon={<Plus size={14} />} onClick={() => setDialog("contact")}>
                New contact
              </Button>
            }
          >
            {org.contacts.length ? (
              <table className="simple-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Job title</th>
                    <th>Email</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {org.contacts.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <Link to={`/contacts/${c.id}`}>{c.name}</Link>
                      </td>
                      <td>{c.job_title}</td>
                      <td>{c.email}</td>
                      <td>
                        <StatusBadge status={c.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <EmptyState title="No contacts yet.">Add the people you deal with here.</EmptyState>
            )}
          </Panel>
          <Panel
            title="Deals"
            meta={
              <Button size="small" icon={<Plus size={14} />} onClick={() => setDialog("deal")}>
                New deal
              </Button>
            }
          >
            {org.deals.length ? (
              <table className="simple-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Stage</th>
                    <th>Contact</th>
                    <th className="right">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {org.deals.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <Link to={`/deals/${d.id}`}>{d.name}</Link> {d.is_late ? <LateBadge /> : null}
                      </td>
                      <td>
                        <StageBadge stage={d.stage} />
                      </td>
                      <td>{d.contact_name ?? <span className="muted">None</span>}</td>
                      <td className="right mono">{money(d.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <EmptyState title="No deals yet.">Add one to start tracking a sale.</EmptyState>
            )}
          </Panel>
        </div>
      </div>
      <OrganizationForm open={dialog === "edit"} onOpenChange={close} organization={org} />
      <ContactForm open={dialog === "contact"} onOpenChange={close} organizationId={org.id} />
      <DealForm open={dialog === "deal"} onOpenChange={close} organizationId={org.id} />
      {dialog === "delete" ? (
        <ConfirmDelete
          kind="organization"
          id={org.id}
          name={org.name}
          open
          onOpenChange={close}
          onDeleted={() => navigate("/organizations")}
        />
      ) : null}
    </>
  );
}

export function RecordHeaderSkeleton() {
  return <p className="muted">Loading…</p>;
}
