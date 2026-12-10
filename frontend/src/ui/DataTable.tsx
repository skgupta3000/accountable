import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { Button } from "./Button";
import { RowMenu } from "./RowMenu";
import type { SortDir } from "./useListParams";

export type Column<T> = {
  id: string;
  header: string;
  sort?: string; // the API's sort name, if the column can be sorted
  align?: "right";
  className?: string;
  cell: (row: T) => ReactNode;
};

type Props<T extends { id: number }> = {
  label: string;
  columns: Column<T>[];
  rows: T[];
  total: number;
  page: number;
  pageSize?: number;
  sort: string;
  dir: SortDir;
  onSort: (key: string) => void;
  onPage: (page: number) => void;
  onRowClick?: (row: T) => void;
  rowLabel: (row: T) => string;
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  loading?: boolean;
  empty: ReactNode;
};

const features = tableFeatures({});

/**
 * The shared table (R-TBL-01, R-TBL-02): sortable headings with an arrow for the direction,
 * server-side paging, a row menu with Edit and Delete, and rows that open the record.
 * Sorting and paging happen in the API; TanStack Table renders the columns.
 */
export function DataTable<T extends { id: number }>(props: Props<T>) {
  const { label, columns, rows, total, page, pageSize = 50, sort, dir, onSort, onPage, onRowClick, rowLabel } = props;
  const { onEdit, onDelete, loading, empty } = props;

  const columnDefs = useMemo(() => {
    const helper = createColumnHelper<typeof features, T>();
    const defs = columns.map((col) =>
      helper.display({ id: col.id, header: col.header, cell: ({ row }) => col.cell(row.original) }),
    );
    if (onEdit || onDelete) {
      defs.push(
        helper.display({
          id: "actions",
          header: "",
          cell: ({ row }) => (
            <RowMenu
              label={rowLabel(row.original)}
              onEdit={() => onEdit?.(row.original)}
              onDelete={() => onDelete?.(row.original)}
            />
          ),
        }),
      );
    }
    return defs;
  }, [columns, onEdit, onDelete, rowLabel]);

  const table = useTable({ features, columns: columnDefs, data: rows });
  const byId = useMemo(() => Object.fromEntries(columns.map((c) => [c.id, c])), [columns]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);

  return (
    <section className="panel data-panel" aria-label={label} aria-busy={loading || undefined}>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const col = byId[header.column.id] as Column<T> | undefined;
                  const sorted = col?.sort && col.sort === sort;
                  const ariaSort = sorted ? (dir === "asc" ? "ascending" : "descending") : undefined;
                  return (
                    <th key={header.id} className={col?.align === "right" ? "right" : undefined} aria-sort={ariaSort}>
                      {col?.sort ? (
                        <button
                          type="button"
                          className={`sort-btn${sorted ? " sorted" : ""}`}
                          onClick={() => onSort(col.sort!)}
                        >
                          {col.header}
                          {sorted ? (
                            dir === "asc" ? (
                              <ArrowUp size={13} aria-hidden="true" />
                            ) : (
                              <ArrowDown size={13} aria-hidden="true" />
                            )
                          ) : null}
                        </button>
                      ) : header.column.id === "actions" ? (
                        <span className="visually-hidden">Actions</span>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.original.id}
                className={onRowClick ? "clickable" : undefined}
                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
              >
                {row.getAllCells().map((cell) => {
                  const col = byId[cell.column.id] as Column<T> | undefined;
                  const className =
                    cell.column.id === "actions" ? "actions" : [col?.className, col?.align].filter(Boolean).join(" ");
                  return (
                    <td key={cell.id} className={className || undefined}>
                      <table.FlexRender cell={cell} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && !loading ? empty : null}
      {total > 0 ? (
        <div className="pager">
          <span>
            Showing <span className="mono">{first.toLocaleString("en-US")}</span>–
            <span className="mono">{last.toLocaleString("en-US")}</span> of{" "}
            <span className="mono">{total.toLocaleString("en-US")}</span>
          </span>
          {pages > 1 ? (
            <span className="pages">
              <Button
                variant="ghost"
                size="small"
                disabled={page <= 1}
                onClick={() => onPage(page - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft size={16} />
              </Button>
              <span>
                Page {page} of {pages}
              </span>
              <Button
                variant="ghost"
                size="small"
                disabled={page >= pages}
                onClick={() => onPage(page + 1)}
                aria-label="Next page"
              >
                <ChevronRight size={16} />
              </Button>
            </span>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
