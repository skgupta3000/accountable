import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { keys } from "../../lib/queryKeys";
import type { Deal, Stage } from "../../lib/types";

export type Column = { stage: Stage; count: number; value: number; expected: number; deals: Deal[] };
export type Board = {
  columns: Column[];
  totals: { count: number; value: number; expected: number; late: number };
  closed_since: string;
};
export type Move = { stage: Stage; before_id: number | null; after_id: number | null };

export function usePipeline() {
  return useQuery({ queryKey: keys.pipeline, queryFn: ({ signal }) => api<Board>("/pipeline", { signal }) });
}

export function moveDeal(id: number, move: Move) {
  return api<Deal>(`/deals/${id}/move`, { method: "POST", body: move });
}
