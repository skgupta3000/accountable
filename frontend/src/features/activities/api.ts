import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { refresh } from "../../lib/queryKeys";
import type { Activity, Deal, ListResponse } from "../../lib/types";
import { useSave } from "../../lib/useSave";

export type ActivityInput = {
  type: "note" | "call" | "email";
  description: string;
  contact_id: number | null;
  deal_id: number | null;
  occurred_at: string;
  follow_up_date: string | null;
};

export function useSaveActivity() {
  return useSave<Partial<ActivityInput> & { follow_up_done?: boolean }, Activity>("/activities", "activity");
}

export function useDeleteActivity() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/activities/${id}`, { method: "DELETE" }),
    onSuccess: () => refresh(client, "activity"),
  });
}

/** Deals at an organization, for the activity form's deal picker. */
export function useDealOptions(organizationId: number | null) {
  return useQuery({
    queryKey: ["deals", "options", organizationId],
    queryFn: () =>
      api<ListResponse<Deal>>(`/deals?organization_id=${organizationId}&sort=name&page_size=200`).then((r) =>
        r.items.map((d) => ({ id: d.id, name: d.name })),
      ),
    enabled: Boolean(organizationId),
  });
}
