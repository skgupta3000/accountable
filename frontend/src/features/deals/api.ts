import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, query } from "../../lib/api";
import { keys } from "../../lib/queryKeys";
import type { Deal, DealRecord, ListResponse, Stage } from "../../lib/types";
import { useSave } from "../../lib/useSave";
import type { ListParams } from "../../ui/useListParams";

export type DealInput = {
  name: string;
  organization_id: number;
  contact_id: number | null;
  stage: Stage;
  value: number; // cents
  probability: number;
  close_date: string | null;
};

export function useDeals(params: ListParams) {
  return useQuery({
    queryKey: keys.dealList(params),
    queryFn: ({ signal }) =>
      api<ListResponse<Deal>>(
        `/deals${query({ q: params.q, sort: params.sort, dir: params.dir, page: params.page, ...params.filters })}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
  });
}

export function useDeal(id: number) {
  return useQuery({ queryKey: keys.deal(id), queryFn: ({ signal }) => api<DealRecord>(`/deals/${id}`, { signal }) });
}

export function useSaveDeal() {
  return useSave<Partial<DealInput>, Deal>("/deals", "deal");
}
