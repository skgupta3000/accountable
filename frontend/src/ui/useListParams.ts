import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";

export type SortDir = "asc" | "desc";

export type ListParams = {
  q: string;
  sort: string;
  dir: SortDir;
  page: number;
  filters: Record<string, string>;
};

/**
 * A table's search, sort, page and filters, kept in the URL so a refresh keeps the view (R-TBL-06).
 * Defaults are left out of the URL to keep it short.
 */
const NO_FILTERS: readonly string[] = [];

export function useListParams(defaults: { sort: string; dir: SortDir }, filterNames = NO_FILTERS) {
  const [search, setSearch] = useSearchParams();
  const { sort: defaultSort, dir: defaultDir } = defaults;

  const params: ListParams = useMemo(() => {
    const filters: Record<string, string> = {};
    for (const name of filterNames) {
      const value = search.get(name);
      if (value) filters[name] = value;
    }
    const dir = search.get("dir");
    return {
      q: search.get("q") ?? "",
      sort: search.get("sort") ?? defaultSort,
      dir: dir === "asc" || dir === "desc" ? dir : defaultDir,
      page: Math.max(1, Number(search.get("page")) || 1),
      filters,
    };
  }, [search, defaultSort, defaultDir, filterNames]);

  const update = useCallback(
    (changes: Record<string, string | null>, replace = false) => {
      setSearch(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value === null || value === "") next.delete(key);
            else next.set(key, value);
          }
          return next;
        },
        { replace },
      );
    },
    [setSearch],
  );

  return {
    params,
    setQuery: (q: string) => update({ q, page: null }, true),
    toggleSort: (key: string) => {
      const dir: SortDir = params.sort === key && params.dir === "asc" ? "desc" : "asc";
      update({ sort: key, dir, page: null });
    },
    setPage: (page: number) => update({ page: page > 1 ? String(page) : null }),
    setFilter: (name: string, value: string | null) => update({ [name]: value, page: null }),
    setFilters: (values: Record<string, string | null>) => update({ ...values, page: null }),
  };
}
