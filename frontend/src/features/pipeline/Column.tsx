import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import { memo } from "react";
import { money } from "../../lib/format";
import type { Deal, Stage } from "../../lib/types";
import { stageInfo } from "../deals/stages";
import { DealCard } from "./DealCard";

export const FIRST = 5; // cards a column shows at first, as in mockup D
export const MORE = 50; // cards each "more" click adds; 50 at a time keeps dragging smooth (Concern 9)

type Props = {
  stage: Stage;
  deals: Deal[]; // the cards to show, in order
  count: number;
  value: number;
  expected: number;
  largestOpen: number;
  limit: number;
  onShowMore: (stage: Stage) => void;
  onShowFewer: (stage: Stage) => void;
  onAdd: (stage: Stage) => void;
  onOpen: (deal: Deal) => void;
};

/** One stage: its head with totals, "Add deal", and its cards (R-PIPE-02). */
export const Column = memo(function Column({
  stage,
  deals,
  count,
  value,
  expected,
  largestOpen,
  limit,
  onShowMore,
  onShowFewer,
  onAdd,
  onOpen,
}: Props) {
  const info = stageInfo(stage);
  const { setNodeRef } = useDroppable({ id: `column:${stage}` });
  const shown = deals.slice(0, limit);
  const hidden = deals.length - shown.length;
  return (
    <section className="col" aria-label={`${info.label} column`} data-stage={stage}>
      <div className="col-h">
        <div className="t">
          <span className="pip" style={{ background: info.color }} aria-hidden="true" />
          {info.label}
          <span className="c" data-testid="count">
            {count} {count === 1 ? "deal" : "deals"}
          </span>
        </div>
        <div className="v" data-testid="value">
          {money(value)}
        </div>
        {info.open ? (
          <>
            <div className="e" data-testid="expected">
              {money(expected)} expected
            </div>
            <div className="share" aria-hidden="true">
              <div style={{ width: `${largestOpen ? (value / largestOpen) * 100 : 0}%`, background: info.color }} />
            </div>
          </>
        ) : (
          <div className="closed-note">Closed in the last 30 days</div>
        )}
      </div>
      <button type="button" className="add-deal" onClick={() => onAdd(stage)} aria-label={`Add deal to ${info.label}`}>
        <Plus size={14} strokeWidth={2} aria-hidden="true" />
        Add deal
      </button>
      <div ref={setNodeRef} className="col-body">
        <SortableContext id={stage} items={shown.map((d) => d.id)} strategy={verticalListSortingStrategy}>
          {shown.map((deal) => (
            <DealCard key={deal.id} deal={deal} onOpen={onOpen} />
          ))}
        </SortableContext>
        {hidden > 0 ? (
          <button
            type="button"
            className="more"
            onClick={() => onShowMore(stage)}
            aria-label={`Show ${Math.min(hidden, MORE)} more in ${info.label}`}
          >
            {hidden} more
          </button>
        ) : limit > FIRST && deals.length > FIRST ? (
          <button
            type="button"
            className="more"
            onClick={() => onShowFewer(stage)}
            aria-label={`Show fewer in ${info.label}`}
          >
            Show fewer
          </button>
        ) : null}
      </div>
    </section>
  );
});
