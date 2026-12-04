// Applying a card move to the board data, so totals change at once (R-PIPE-05).
import type { Deal, Stage } from "../../lib/types";
import { isLate, isOpen, usualProbability } from "../deals/stages";
import type { Board } from "./api";

/** The cards either side of `index` in a column, as the move endpoint wants them. */
export function neighbours(ids: number[], index: number): { before_id: number | null; after_id: number | null } {
  return { before_id: index > 0 ? ids[index - 1] : null, after_id: index < ids.length - 1 ? ids[index + 1] : null };
}

/** The board after moving `dealId` to `stage` at `index` (in that column's full order). */
export function applyMove(board: Board, dealId: number, stage: Stage, index: number, today: string): Board {
  const from = board.columns.find((c) => c.deals.some((d) => d.id === dealId));
  if (!from) return board;
  const original = from.deals.find((d) => d.id === dealId)!;
  let deal: Deal = original;
  if (stage !== original.stage) {
    const probability = usualProbability(stage);
    const close_date = isOpen(stage) ? original.close_date : today;
    deal = {
      ...original,
      stage,
      probability,
      close_date,
      expected: Math.round((original.value * probability) / 100),
      is_late: isLate(stage, close_date, today),
    };
  }
  const columns = board.columns.map((column) => {
    let deals = column.deals.filter((d) => d.id !== dealId);
    if (column.stage === stage) {
      deals = [...deals];
      deals.splice(Math.max(0, Math.min(index, deals.length)), 0, deal);
    }
    return {
      ...column,
      deals,
      count: deals.length,
      value: deals.reduce((sum, d) => sum + d.value, 0),
      expected: deals.reduce((sum, d) => sum + d.expected, 0),
    };
  });
  const open = columns.filter((c) => isOpen(c.stage));
  return {
    ...board,
    columns,
    totals: {
      count: open.reduce((sum, c) => sum + c.count, 0),
      value: open.reduce((sum, c) => sum + c.value, 0),
      expected: open.reduce((sum, c) => sum + c.expected, 0),
      late: columns.flatMap((c) => c.deals).filter((d) => d.is_late).length,
    },
  };
}
