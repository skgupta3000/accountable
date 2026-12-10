import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Deal, Stage } from "../../lib/types";
import { mockApi, renderWithApp } from "../../test/render";
import type { Board } from "./api";
import { applyMove } from "./moves";
import { PipelinePage } from "./PipelinePage";
import { useMoveDeal } from "./useMoveDeal";

const TODAY = "2026-12-02";
const deal = (id: number, stage: Stage, value: number, probability: number, extra: Partial<Deal> = {}) =>
  ({
    id,
    name: `Deal ${id}`,
    organization_id: 1,
    organization_name: "Acme",
    contact_id: null,
    contact_name: null,
    stage,
    value,
    probability,
    expected: Math.round((value * probability) / 100),
    close_date: "2027-01-10",
    is_late: false,
    position: id,
    ...extra,
  }) as unknown as Deal;

function boardOf(deals: Deal[]): Board {
  const empty: Board = {
    columns: (["new", "qualified", "proposal", "negotiation", "won", "lost"] as Stage[]).map((stage) => ({
      stage,
      count: 0,
      value: 0,
      expected: 0,
      deals: [],
    })),
    totals: { count: 0, value: 0, expected: 0, late: 0 },
    closed_since: "2026-11-03",
  };
  // Build the figures the same way the server does, by moving every deal into place.
  const start: Board = {
    ...empty,
    columns: empty.columns.map((c) => ({ ...c, deals: c.stage === "new" ? deals : [] })),
  };
  return deals.reduce((b, d) => applyMove(b, d.id, d.stage, 999, TODAY), start);
}

const START = boardOf([deal(1, "new", 1_000_000, 10), deal(2, "new", 500_000, 10), deal(3, "proposal", 2_000_000, 50)]);

function Mover() {
  const move = useMoveDeal();
  return (
    <button onClick={() => move.mutate({ dealId: 1, stage: "proposal", ids: [1, 3], index: 0 })}>Move deal 1</button>
  );
}

function setup(answer: () => unknown) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  let board = START;
  mockApi({
    "GET /api/pipeline": () => board,
    "POST /api/deals/1/move": async () => {
      await gate;
      const result = answer();
      if (!(result instanceof Response)) board = applyMove(START, 1, "proposal", 0, TODAY);
      return result;
    },
  });
  renderWithApp(
    <>
      <PipelinePage />
      <Mover />
    </>,
  );
  return { release };
}

const column = (label: string) => screen.getByRole("region", { name: `${label} column` });
const figure = (label: string, id: string) => within(column(label)).getByTestId(id).textContent;

describe("moving a card on the board", () => {
  it("updates column and board totals straight away", async () => {
    const { release } = setup(() => ({ id: 1 }));
    await screen.findByText("Deal 1");
    expect(figure("New", "count")).toBe("2 deals");
    expect(screen.getByTestId("open-expected")).toHaveTextContent("$11,500");

    await userEvent.click(screen.getByRole("button", { name: "Move deal 1" }));
    // The server hasn't answered yet.
    await waitFor(() => expect(figure("Proposal", "count")).toBe("2 deals"));
    expect(figure("New", "count")).toBe("1 deal");
    expect(figure("New", "value")).toBe("$5,000");
    expect(figure("Proposal", "value")).toBe("$30,000");
    expect(figure("Proposal", "expected")).toBe("$15,000 expected"); // 50% of both
    expect(screen.getByTestId("open-value")).toHaveTextContent("$35,000");
    expect(screen.getByTestId("open-expected")).toHaveTextContent("$15,500");
    expect(
      within(column("Proposal"))
        .getAllByText(/^Deal/)
        .map((n) => n.textContent),
    ).toEqual(["Deal 1", "Deal 3"]);

    act(release);
    await waitFor(() => expect(figure("Proposal", "count")).toBe("2 deals"));
    expect(screen.queryByText(/wasn.t moved/)).toBeNull();
  });

  it("puts the card back and says why if the server refuses", async () => {
    const { release } = setup(
      () =>
        new Response(JSON.stringify({ detail: "That deal doesn't exist. It may have been deleted." }), { status: 404 }),
    );
    await screen.findByText("Deal 1");
    await userEvent.click(screen.getByRole("button", { name: "Move deal 1" }));
    await waitFor(() => expect(figure("Proposal", "count")).toBe("2 deals"));
    act(release);
    expect(
      await screen.findByText("The deal wasn't moved. That deal doesn't exist. It may have been deleted."),
    ).toBeInTheDocument();
    expect(figure("Proposal", "count")).toBe("1 deal");
    expect(figure("New", "count")).toBe("2 deals");
    expect(screen.getByTestId("open-value")).toHaveTextContent("$35,000");
    expect(screen.getByTestId("open-expected")).toHaveTextContent("$11,500");
  });

  it("moving to Won takes the deal out of the open totals and dates it today", () => {
    const after = applyMove(START, 3, "won", 0, TODAY);
    const won = after.columns.find((c) => c.stage === "won")!;
    expect(won.deals[0]).toMatchObject({ stage: "won", probability: 100, close_date: TODAY });
    expect(after.totals).toMatchObject({ count: 2, value: 1_500_000, expected: 150_000 });
  });
});
