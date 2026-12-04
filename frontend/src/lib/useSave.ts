import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { refresh, type Change } from "./queryKeys";

/** Create (POST) or update (PATCH) a record, then refresh what the change affects. */
export function useSave<TBody, TResult>(path: string, change: Change) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: TBody }) =>
      api<TResult>(id ? `${path}/${id}` : path, { method: id ? "PATCH" : "POST", body }),
    onSuccess: () => refresh(client, change),
  });
}
