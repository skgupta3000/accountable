import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import type { Organization } from "../../lib/types";
import { Button } from "../../ui/Button";
import { ConfirmDelete } from "../../ui/ConfirmDelete";
import { DataTable, type Column } from "../../ui/DataTable";
import { EmptyState } from "../../ui/EmptyState";
import { PageHeader } from "../../ui/PageHeader";
import { SearchBox } from "../../ui/SearchBox";
import { useListParams } from "../../ui/useListParams";
import { useOrganizations } from "./api";
import { OrganizationForm } from "./OrganizationForm";

const DEFAULT_SORT = { sort: "name", dir: "asc" } as const;

const COLUMNS: Column<Organization>[] = [
  { id: "name", header: "Name", sort: "name", className: "name", cell: (o) => o.name },
  { id: "industry", header: "Industry", sort: "industry", cell: (o) => o.industry ?? "" },
  {
    id: "website",
    header: "Website",
    sort: "website",
    cell: (o) =>
      o.website ? (
        <a href={o.website} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
          {o.website.replace(/^https?:\/\/(www\.)?/, "")}
        </a>
      ) : null,
  },
  {
    id: "contacts",
    header: "Contacts",
    sort: "contacts",
    align: "right",
    className: "mono",
    cell: (o) => o.contact_count,
  },
  { id: "deals", header: "Deals", sort: "deals", align: "right", className: "mono", cell: (o) => o.deal_count },
];

export function OrganizationsPage() {
  const navigate = useNavigate();
  const { params, setQuery, toggleSort, setPage } = useListParams(DEFAULT_SORT);
  const list = useOrganizations(params);
  const [editing, setEditing] = useState<Organization | "new" | null>(null);
  const [deleting, setDeleting] = useState<Organization | null>(null);
  const columns = useMemo(() => COLUMNS, []);

  return (
    <>
      <PageHeader
        title="Organizations"
        actions={
          <Button variant="primary" icon={<Plus size={16} strokeWidth={2.2} />} onClick={() => setEditing("new")}>
            New organization
          </Button>
        }
      />
      <div className="table-tools">
        <SearchBox value={params.q} onChange={setQuery} placeholder="Search organizations" />
      </div>
      <DataTable
        label="Organizations"
        columns={columns}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={params.page}
        sort={params.sort}
        dir={params.dir}
        onSort={toggleSort}
        onPage={setPage}
        loading={list.isPending}
        rowLabel={(o) => o.name}
        onRowClick={(o) => navigate(`/organizations/${o.id}`)}
        onEdit={setEditing}
        onDelete={setDeleting}
        empty={
          params.q ? (
            <EmptyState title="No organizations match your search.">
              Try a different name, website or industry.
            </EmptyState>
          ) : (
            <EmptyState title="No organizations yet.">Add one to get started.</EmptyState>
          )
        }
      />
      <OrganizationForm
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        organization={editing && editing !== "new" ? editing : undefined}
      />
      {deleting ? (
        <ConfirmDelete
          kind="organization"
          id={deleting.id}
          name={deleting.name}
          open
          onOpenChange={(open) => !open && setDeleting(null)}
        />
      ) : null}
    </>
  );
}
