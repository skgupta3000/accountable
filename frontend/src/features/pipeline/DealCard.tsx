import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { memo } from "react";
import { cardDate, initials, money } from "../../lib/format";
import type { Deal } from "../../lib/types";
import { LateBadge } from "../deals/StageBadge";
import { isOpen } from "../deals/stages";

/** A card's content (R-PIPE-03). Won and Lost cards are compact. */
export const CardBody = memo(function CardBody({ deal }: { deal: Deal }) {
  if (!isOpen(deal.stage)) {
    return (
      <>
        <div className="val">{money(deal.value)}</div>
        <div className="n">{deal.name}</div>
        <div className="o">{deal.organization_name}</div>
        {deal.close_date ? <span className="dt">Closed {cardDate(deal.close_date)}</span> : null}
      </>
    );
  }
  return (
    <>
      <div className="val">{money(deal.value)}</div>
      <div className="n">{deal.name}</div>
      <div className="o">{deal.organization_name}</div>
      <div className="f">
        {deal.contact_name ? (
          <span className="av" title={deal.contact_name}>
            {initials(deal.contact_name)}
          </span>
        ) : (
          <span />
        )}
        {deal.is_late && deal.close_date ? (
          <LateBadge>Late · {cardDate(deal.close_date)}</LateBadge>
        ) : deal.close_date ? (
          <span className="dt">Close {cardDate(deal.close_date)}</span>
        ) : null}
      </div>
    </>
  );
});

type Props = { deal: Deal; onOpen: (deal: Deal) => void };

/** A draggable card. Click or Enter opens the deal; Space picks it up to move with the keyboard. */
export const DealCard = memo(function DealCard({ deal, onOpen }: Props) {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: deal.id });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      role="button"
      tabIndex={0}
      aria-roledescription="deal card"
      aria-label={`${deal.name}, ${deal.organization_name}, ${money(deal.value)}`}
      data-deal={deal.id}
      className={`card${isOpen(deal.stage) ? "" : " closed"}${isDragging ? " placeholder" : ""}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      onClick={() => onOpen(deal)}
      onKeyDown={(event) => {
        listeners?.onKeyDown?.(event);
        if (event.key === "Enter" && !event.defaultPrevented) onOpen(deal);
      }}
    >
      <CardBody deal={deal} />
    </div>
  );
});
