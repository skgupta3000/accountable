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
import { Timeline } from "../activities/Timeline";
import { DealForm } from "../deals/DealForm";
import { LateBadge, StageBadge } from "../deals/StageBadge";
import { useContact } from "./api";
import { ContactForm } from "./ContactForm";
import { StatusBadge } from "./StatusBadge";

/** A contact with their organization, deals and timeline (R-REC-02). */
export function ContactPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const record = useContact(id);
  const [dialog, setDialog] = useState<"edit" | "delete" | "deal" | null>(null);
  const close = (open: boolean) => !open && setDialog(null);

  if (record.error instanceof ApiError && record.error.status === 404) return <NotFound what="contact" />;
  const contact = record.data;
  if (!contact) return <p className="muted">Loading…</p>;

  return (
    <>
      <RecordHeader
        section={{ to: "/contacts", label: "Contacts" }}
        title={contact.name}
        sub={
          <>
            {contact.job_title ? `${contact.job_title} at ` : ""}
            <Link to={`/organizations/${contact.organization.id}`}>{contact.organization.name}</Link>
          </>
        }
        onEdit={() => setDialog("edit")}
        onDelete={() => setDialog("delete")}
      />
      <div className="record-grid">
        <div className="stack">
          <Panel title="Details">
            <dl className="details">
              <dt>Status</dt>
              <dd>
                <StatusBadge status={contact.status} />
              </dd>
              <dt>Organization</dt>
              <dd>
                <Link to={`/organizations/${contact.organization.id}`}>{contact.organization.name}</Link>
              </dd>
              <dt>Job title</dt>
              <dd>{contact.job_title ?? <span className="muted">Not set</span>}</dd>
              <dt>Email</dt>
              <dd>
                {contact.email ? (
                  <a href={`mailto:${contact.email}`}>{contact.email}</a>
                ) : (
                  <span className="muted">Not set</span>
                )}
              </dd>
              <dt>Phone</dt>
              <dd className="mono">{contact.phone ?? <span className="muted">Not set</span>}</dd>
            </dl>
          </Panel>
          <Panel
            title="Deals"
            meta={
              <Button size="small" icon={<Plus size={14} />} onClick={() => setDialog("deal")}>
                New deal
              </Button>
            }
          >
            {contact.deals.length ? (
              <table className="simple-table">
                <tbody>
                  {contact.deals.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <Link to={`/deals/${d.id}`}>{d.name}</Link> {d.is_late ? <LateBadge /> : null}
                        <div style={{ marginTop: 4 }}>
                          <StageBadge stage={d.stage} />
                        </div>
                      </td>
                      <td className="right mono">{money(d.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <EmptyState title="Not the main contact on any deals." />
            )}
          </Panel>
        </div>
        <div className="stack">
          <Timeline
            activities={contact.timeline}
            showing="contact"
            context={{ contact: { id: contact.id, name: contact.name, organization_id: contact.organization_id } }}
          />
        </div>
      </div>
      <ContactForm open={dialog === "edit"} onOpenChange={close} contact={contact} />
      <DealForm
        open={dialog === "deal"}
        onOpenChange={close}
        organizationId={contact.organization_id}
        contactId={contact.id}
      />
      {dialog === "delete" ? (
        <ConfirmDelete
          kind="contact"
          id={contact.id}
          name={contact.name}
          open
          onOpenChange={close}
          onDeleted={() => navigate("/contacts")}
        />
      ) : null}
    </>
  );
}
