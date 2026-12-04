import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { keys } from "../../lib/queryKeys";
import type { Activity, Stage } from "../../lib/types";

export type Dashboard = {
  today: string;
  monthly: { month: string; won_count: number; won_value: number }[];
  pipeline: {
    stages: { stage: Stage; count: number; value: number; expected: number }[];
    count: number;
    value: number;
    expected: number;
  };
  funnel: { stages: { stage: Stage; count: number; value: number }[]; won_share: number };
  kpis: {
    won_this_month: number;
    won_last_month: number;
    open_value: number;
    open_count: number;
    expected: number;
    win_rate: number | null;
    late_count: number;
  };
  recent_activity: Activity[];
  follow_ups: Activity[];
};

export function useDashboard() {
  return useQuery({ queryKey: keys.dashboard, queryFn: ({ signal }) => api<Dashboard>("/dashboard", { signal }) });
}
