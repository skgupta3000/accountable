import { useMutation, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "../../lib/api";
import { todayISO } from "../../lib/format";
import { keys, refresh } from "../../lib/queryKeys";
import type { Stage } from "../../lib/types";
import { useToast } from "../../ui/Toast";
import { moveDeal, type Board } from "./api";
import { applyMove, neighbours } from "./moves";

type Vars = { dealId: number; stage: Stage; ids: number[]; index: number };

/**
 * Moves a card: the board updates at once, the move is sent to the server, and if the server
 * refuses, the card goes back and a message says why (R-PIPE-05).
 * `ids` is the target column's full order with the card already in place at `index`.
 */
export function useMoveDeal() {
  const client = useQueryClient();
  const notify = useToast();
  return useMutation({
    mutationFn: ({ dealId, stage, ids, index }: Vars) => moveDeal(dealId, { stage, ...neighbours(ids, index) }),
    onMutate: async ({ dealId, stage, index }) => {
      await client.cancelQueries({ queryKey: keys.pipeline });
      const before = client.getQueryData<Board>(keys.pipeline);
      if (before) client.setQueryData(keys.pipeline, applyMove(before, dealId, stage, index, todayISO()));
      return { before };
    },
    onError: (error, _vars, context) => {
      if (context?.before) client.setQueryData(keys.pipeline, context.before);
      notify(`The deal wasn't moved. ${errorMessage(error)}`, "error");
    },
    onSettled: () => refresh(client, "dealMove"),
  });
}
