import { Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import type { Deal } from "../../lib/types";
import { Button } from "../../ui/Button";
import { ConfirmDelete } from "../../ui/ConfirmDelete";
import { DataTable } from "../../ui/DataTable";
import { EmptyState } from "../../ui/EmptyState";
import { PageHeader } from "../../ui/PageHeader";
import { SearchBox } from "../../ui/SearchBox";
import { useListParams } from "../../ui/useListParams";
import { useDeals } from "./api";
import { DEAL_COLUMNS } from "./dealColumns";
import { DealForm } from "./DealForm";
import { STAGES } from "./stages";

const DEFAULT_SORT = { sort: "created_at", dir: "desc" } as const;
const FILTERS = ["stage", "late"] as const;

export function DealsPage() {
  const navigate = useNavigate();
  const { params, setQuery, toggleSort, setPage, setFilters } = useListParams(DEFAULT_SORT, FILTERS);
  const list = useDeals(params);
  const [editing, setEditing] = useState<Deal | "new" | null>(null);
  const [deleting, setDeleting] = useState<Deal | null>(null);
  const filter = params.filters.late ? "late" : (params.filters.stage ?? "");

  return (
    <>
      <PageHeader
        title="Deals"
        actions={
          <Button variant="primary" icon={<Plus size={16} strokeWidth={2.2} />} onClick={() => setEditing("new")}>
            New deal
          </Button>
        }
      />
      <div className="table-tools">
        <div className="tabs" role="tablist" aria-label="Filter by stage">
          {[{ id: "", label: "All" }, ...STAGES, { id: "late", label: "Late" }].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              className="tab"
              aria-selected={filter === tab.id}
              onClick={() =>
                setFilters({
                  late: tab.id === "late" ? "true" : null,
                  stage: tab.id && tab.id !== "late" ? tab.id : null,
                })
              }
            >
              {tab.label}
            </button>
          ))}
        </div>
        <SearchBox value={params.q} onChange={setQuery} placeholder="Search deals" />
      </div>
      <DataTable
        label="Deals"
        columns={DEAL_COLUMNS}
        rows={list.data?.items ?? []}
        total={list.data?.total ?? 0}
        page={params.page}
        sort={params.sort}
        dir={params.dir}
        onSort={toggleSort}
        onPage={setPage}
        loading={list.isPending}
        rowLabel={(d) => d.name}
        onRowClick={(d) => navigate(`/deals/${d.id}`)}
        onEdit={setEditing}
        onDelete={setDeleting}
        empty={
          params.q || filter ? (
            <EmptyState title="No deals match.">Try a different search, or another tab.</EmptyState>
          ) : (
            <EmptyState title="No deals yet.">Add one to get started.</EmptyState>
          )
        }
      />
      <DealForm
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        deal={editing && editing !== "new" ? editing : undefined}
      />
      {deleting ? (
        <ConfirmDelete
          kind="deal"
          id={deleting.id}
          name={deleting.name}
          open
          onOpenChange={(open) => !open && setDeleting(null)}
        />
      ) : null}
    </>
  );
}
