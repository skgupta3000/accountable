import { Plus } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import type { Contact, ContactStatus } from "../../lib/types";
import { Button } from "../../ui/Button";
import { ConfirmDelete } from "../../ui/ConfirmDelete";
import { DataTable, type Column } from "../../ui/DataTable";
import { EmptyState } from "../../ui/EmptyState";
import { PageHeader } from "../../ui/PageHeader";
import { SearchBox } from "../../ui/SearchBox";
import { useListParams } from "../../ui/useListParams";
import { useContacts } from "./api";
import { ContactForm } from "./ContactForm";
import { STATUS_STYLE, StatusBadge } from "./StatusBadge";

const DEFAULT_SORT = { sort: "name", dir: "asc" } as const;
const FILTERS = ["status"] as const;
const TABS: { value: ContactStatus | null; label: string }[] = [
  { value: null, label: "All" },
  { value: "lead", label: "Leads" },
  { value: "qualified", label: "Qualified" },
  { value: "customer", label: "Customers" },
];

const COLUMNS: Column<Contact>[] = [
  { id: "name", header: "Name", sort: "name", className: "name", cell: (c) => c.name },
  {
    id: "organization",
    header: "Organization",
    sort: "organization",
    cell: (c) => (
      <Link to={`/organizations/${c.organization_id}`} onClick={(e) => e.stopPropagation()}>
        {c.organization_name}
      </Link>
    ),
  },
  { id: "job_title", header: "Job title", sort: "job_title", cell: (c) => c.job_title ?? "" },
  { id: "email", header: "Email", sort: "email", cell: (c) => c.email ?? "" },
  { id: "phone", header: "Phone", sort: "phone", className: "mono", cell: (c) => c.phone ?? "" },
  { id: "status", header: "Status", sort: "status", cell: (c) => <StatusBadge status={c.status} /> },
];

export function ContactsPage() {
  const navigate = useNavigate();
  const { params, setQuery, toggleSort, setPage, setFilter } = useListParams(DEFAULT_SORT, FILTERS);
  const list = useContacts(params);
  const [editing, setEditing] = useState<Contact | "new" | null>(null);
  const [deleting, setDeleting] = useState<Contact | null>(null);
  const status = (params.filters.status ?? null) as ContactStatus | null;

  return (
    <>
      <PageHeader
        title="Contacts"
        actions={
          <Button variant="primary" icon={<Plus size={16} strokeWidth={2.2} />} onClick={() => setEditing("new")}>
            New contact
          </Button>
        }
      />
      <div className="table-tools">
        <div className="tabs" role="tablist" aria-label="Filter by status">
          {TABS.map((tab) => (
            <button
              key={tab.label}
              type="button"
              role="tab"
              className="tab"
              aria-selected={status === tab.value}
              onClick={() => setFilter("status", tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <SearchBox value={params.q} onChange={setQuery} placeholder="Search contacts" />
      </div>
      <DataTable
        label="Contacts"
        columns={COLUMNS}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={params.page}
        sort={params.sort}
        dir={params.dir}
        onSort={toggleSort}
        onPage={setPage}
        loading={list.isPending}
        rowLabel={(c) => c.name}
        onRowClick={(c) => navigate(`/contacts/${c.id}`)}
        onEdit={setEditing}
        onDelete={setDeleting}
        empty={
          params.q || status ? (
            <EmptyState title={`No ${status ? STATUS_STYLE[status].plural.toLowerCase() : "contacts"} match.`}>
              Try a different search, or another tab.
            </EmptyState>
          ) : (
            <EmptyState title="No contacts yet.">Add one to get started.</EmptyState>
          )
        }
      />
      <ContactForm
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        contact={editing && editing !== "new" ? editing : undefined}
        status={status ?? undefined}
      />
      {deleting ? (
        <ConfirmDelete
          kind="contact"
          id={deleting.id}
          name={deleting.name}
          open
          onOpenChange={(open) => !open && setDeleting(null)}
        />
      ) : null}
    </>
  );
}
