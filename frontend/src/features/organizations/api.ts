import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, query } from "../../lib/api";
import { keys } from "../../lib/queryKeys";
import type { ListResponse, Organization, OrganizationRecord } from "../../lib/types";
import { useSave } from "../../lib/useSave";
import type { ListParams } from "../../ui/useListParams";

export type OrganizationInput = { name: string; website: string | null; industry: string | null; notes: string | null };

export function useOrganizations(params: ListParams) {
  return useQuery({
    queryKey: keys.organizationList(params),
    queryFn: ({ signal }) =>
      api<ListResponse<Organization>>(
        `/organizations${query({ q: params.q, sort: params.sort, dir: params.dir, page: params.page })}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
  });
}

export function useOrganization(id: number) {
  return useQuery({
    queryKey: keys.organization(id),
    queryFn: ({ signal }) => api<OrganizationRecord>(`/organizations/${id}`, { signal }),
  });
}

/** Industries already in use, suggested in the form. */
export function useIndustries() {
  return useQuery({ queryKey: keys.industries, queryFn: () => api<string[]>("/organizations/industries") });
}

/** All organizations, for pickers (there are a few hundred at most). */
export function useOrganizationOptions() {
  return useQuery({
    queryKey: keys.organizationList({ all: true }),
    queryFn: async () => {
      const first = await api<ListResponse<Organization>>("/organizations?sort=name&page_size=200");
      const items = [...first.items];
      for (let page = 2; items.length < first.total; page++) {
        const next = await api<ListResponse<Organization>>(`/organizations?sort=name&page_size=200&page=${page}`);
        if (!next.items.length) break;
        items.push(...next.items);
      }
      return items.map((o) => ({ id: o.id, name: o.name }));
    },
    staleTime: 30_000,
  });
}

export function useSaveOrganization() {
  return useSave<Partial<OrganizationInput>, Organization>("/organizations", "organization");
}
