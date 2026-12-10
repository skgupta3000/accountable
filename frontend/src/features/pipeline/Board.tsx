import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { memo, useCallback, useMemo, useRef, useState, type ComponentProps } from "react";
import type { Deal, Stage } from "../../lib/types";
import { STAGES, stageInfo } from "../deals/stages";
import type { Board as BoardData } from "./api";
import { Column, FIRST, MORE } from "./Column";
import { CardBody } from "./DealCard";
import { useMoveDeal } from "./useMoveDeal";

type Order = Record<Stage, number[]>;

const STAGE_IDS = STAGES.map((s) => s.id);

/** The column a card is in on the page. The dragged card is always on show, so this is where it is now. */
const stageOnPage = (id: UniqueIdentifier) =>
  document.querySelector(`[data-deal="${id}"]`)?.closest<HTMLElement>("[data-stage]")?.dataset.stage as
    Stage | undefined;

/**
 * Keyboard moves: Left and Right jump to the next column (to the top of its cards), Up and Down
 * move within the column.
 */
const keyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
  const step = event.code === "ArrowRight" ? 1 : event.code === "ArrowLeft" ? -1 : 0;
  if (!step) return sortableKeyboardCoordinates(event, args);
  event.preventDefault();
  const active = args.context.active;
  const from = active ? stageOnPage(active.id) : undefined;
  const next = from ? STAGE_IDS[STAGE_IDS.indexOf(from) + step] : undefined;
  const body = next ? document.querySelector(`[data-stage="${next}"] .col-body`) : null;
  if (!body) return undefined;
  const rect = body.getBoundingClientRect();
  return { x: rect.left, y: rect.top + 2 };
};

const orderOf = (board: BoardData): Order =>
  Object.fromEntries(board.columns.map((c) => [c.stage, c.deals.map((d) => d.id)])) as Order;

const matchesTerm = (d: Deal, term: string) =>
  !term || [d.name, d.organization_name, d.contact_name ?? ""].some((text) => text.toLowerCase().includes(term));

/** A column's cards in order: the ones that match the search, plus `keepId` so a dragged card stays in view. */
const dealsToShow = (ids: number[], byId: Map<number, Deal>, term: string, keepId?: number) =>
  ids.map((id) => byId.get(id)).filter((d): d is Deal => !!d && (matchesTerm(d, term) || d.id === keepId));

type BoardColumnProps = Omit<ComponentProps<typeof Column>, "deals"> & {
  ids: number[];
  byId: Map<number, Deal>;
  term: string;
  keepId?: number;
};

/**
 * A column whose card list is rebuilt only when its own order, the deals or the search change,
 * so a drag over one column doesn't re-render the others.
 */
const BoardColumn = memo(function BoardColumn({ ids, byId, term, keepId, ...props }: BoardColumnProps) {
  const deals = useMemo(() => dealsToShow(ids, byId, term, keepId), [ids, byId, term, keepId]);
  return <Column {...props} deals={deals} />;
});

type Props = { board: BoardData; filter: string; onAdd: (stage: Stage) => void; onOpen: (deal: Deal) => void };

/** The six columns with drag and drop between and within them (R-PIPE-05, R-PIPE-08). */
export function Board({ board, filter, onAdd, onOpen }: Props) {
  const move = useMoveDeal();
  const [active, setActive] = useState<Deal | null>(null);
  // The order on show is the server's, except while a card is being dragged, and after a drop
  // until the board catches up with it, so the card lands where it was dropped.
  const [local, setLocal] = useState<{ order: Order; board: BoardData } | null>(null);
  const serverOrder = useMemo(() => orderOf(board), [board]);
  const order = local && (active || local.board === board) ? local.order : serverOrder;
  const [limits, setLimits] = useState<Record<string, number>>({});
  // The column the dragged card is over, if it needs one more card on show so the card doesn't
  // push another out of view. Kept only if the card is dropped there.
  const [dragExtra, setDragExtra] = useState<Stage | null>(null);
  const limitOf = (stage: Stage) => (limits[stage] ?? FIRST) + (dragExtra === stage ? 1 : 0);
  const startOrder = useRef<Order | null>(null);

  const byId = useMemo(() => new Map(board.columns.flatMap((c) => c.deals).map((d) => [d.id, d])), [board]);
  const term = filter.trim().toLowerCase();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: keyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );

  const containerOf = (id: UniqueIdentifier): Stage | undefined => {
    if (typeof id === "string" && id.startsWith("column:")) return id.slice(7) as Stage;
    return (Object.keys(order) as Stage[]).find((s) => order[s].includes(Number(id)));
  };

  const onDragStart = ({ active: a }: DragStartEvent) => {
    startOrder.current = order;
    setLocal({ order, board });
    setActive(byId.get(Number(a.id)) ?? null);
  };

  // Moving over another column puts the card there straight away, so it can be placed anywhere in it.
  const onDragOver = ({ active: a, over }: DragOverEvent) => {
    if (!over) return;
    const from = containerOf(a.id);
    const to = containerOf(over.id);
    if (!from || !to || from === to) return;
    const id = Number(a.id);
    const overCard = Number(over.id);
    // Where it goes: before the card it's over, or after it if it's past that card's middle;
    // over the column's empty space, just below the last card on show.
    const limit = limits[to] ?? FIRST;
    const visible = dealsToShow(order[to], byId, term, active?.id)
      .filter((d) => d.id !== id)
      .slice(0, limit);
    const dragged = a.rect.current.translated;
    const below = !!dragged && dragged.top + dragged.height / 2 > over.rect.top + over.rect.height / 2;
    const overVisible = visible.findIndex((d) => d.id === overCard);
    const afterId = overVisible >= 0 ? (below ? overCard : null) : (visible.at(-1)?.id ?? null);
    const beforeId = overVisible >= 0 && !below ? overCard : null;
    // The column shows one more card while this one is in it, so no card is pushed out of view.
    // Only one column at a time, so dragging back and forth doesn't keep adding cards.
    setDragExtra(visible.length === limit ? to : null);
    setLocal((prev) => {
      if (!prev) return prev;
      const target = prev.order[to].filter((x) => x !== id);
      const index = beforeId !== null ? target.indexOf(beforeId) : afterId !== null ? target.indexOf(afterId) + 1 : 0;
      target.splice(index, 0, id);
      return { ...prev, order: { ...prev.order, [from]: prev.order[from].filter((x) => x !== id), [to]: target } };
    });
  };

  const onDragEnd = ({ active: a, over }: DragEndEvent) => {
    const id = Number(a.id);
    const deal = byId.get(id);
    const original = startOrder.current;
    const extra = dragExtra;
    setActive(null);
    setDragExtra(null);
    startOrder.current = null;
    if (!over || !deal || !original) {
      setLocal(null);
      return;
    }
    const stage = containerOf(a.id)!;
    // Dropped in another column that needed room: keep the extra card on show.
    if (extra === stage && stage !== deal.stage) setLimits((l) => ({ ...l, [stage]: (l[stage] ?? FIRST) + 1 }));
    let ids = order[stage];
    const overIndex = ids.indexOf(Number(over.id));
    const fromIndex = ids.indexOf(id);
    if (overIndex >= 0 && overIndex !== fromIndex) ids = arrayMove(ids, fromIndex, overIndex);
    setLocal({ order: { ...order, [stage]: ids }, board });
    const index = ids.indexOf(id);
    const unchanged = stage === deal.stage && original[stage].indexOf(id) === index;
    if (!unchanged) move.mutate({ dealId: id, stage, ids, index });
  };

  const announcements: Announcements = {
    onDragStart: ({ active: a }) =>
      `Picked up ${byId.get(Number(a.id))?.name}. Use the arrow keys to move it, Space to drop it, Escape to cancel.`,
    onDragOver: ({ active: a, over }) => {
      const stage = over && containerOf(over.id);
      return stage ? `${byId.get(Number(a.id))?.name} is over ${stageInfo(stage).label}.` : undefined;
    },
    onDragEnd: ({ active: a, over }) => {
      const stage = over && containerOf(over.id);
      return stage ? `Dropped ${byId.get(Number(a.id))?.name} in ${stageInfo(stage).label}.` : "Move cancelled.";
    },
    onDragCancel: ({ active: a }) => `Move of ${byId.get(Number(a.id))?.name} cancelled.`,
  };

  const showMore = useCallback((stage: Stage) => setLimits((l) => ({ ...l, [stage]: (l[stage] ?? FIRST) + MORE })), []);
  const showFewer = useCallback((stage: Stage) => setLimits((l) => ({ ...l, [stage]: FIRST })), []);

  const largestOpen = Math.max(0, ...board.columns.filter((c) => stageInfo(c.stage).open).map((c) => c.value));

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setLocal(null);
        startOrder.current = null;
        setActive(null);
        setDragExtra(null);
      }}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            "To move a deal, press Space to pick it up, use the arrow keys, then press Space to drop it. Press Enter to open it.",
        },
      }}
    >
      <div className="board">
        {STAGES.map((info) => {
          const column = board.columns.find((c) => c.stage === info.id)!;
          return (
            <BoardColumn
              key={info.id}
              stage={info.id}
              ids={order[info.id]}
              byId={byId}
              term={term}
              keepId={term ? active?.id : undefined}
              count={column.count}
              value={column.value}
              expected={column.expected}
              largestOpen={largestOpen}
              limit={limitOf(info.id)}
              onShowMore={showMore}
              onShowFewer={showFewer}
              onAdd={onAdd}
              onOpen={onOpen}
            />
          );
        })}
      </div>
      <DragOverlay dropAnimation={{ duration: 180, easing: "ease-out" }}>
        {active ? (
          <div className={`card lifted${stageInfo(active.stage).open ? "" : " closed"}`}>
            <CardBody deal={active} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
