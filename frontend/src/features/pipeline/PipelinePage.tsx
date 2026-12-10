import { Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { money } from "../../lib/format";
import type { Stage } from "../../lib/types";
import { Button } from "../../ui/Button";
import { SearchBox } from "../../ui/SearchBox";
import { DealForm } from "../deals/DealForm";
import { usePipeline } from "./api";
import { Board } from "./Board";
import "./pipeline.css";

/** The pipeline board, as in mockup D (R-PIPE-01 to R-PIPE-08). */
export function PipelinePage() {
  const navigate = useNavigate();
  const board = usePipeline();
  const [filter, setFilter] = useState("");
  const [adding, setAdding] = useState<Stage | null>(null);
  const totals = board.data?.totals;

  return (
    <>
      <header className="pipe-head">
        <h1>Pipeline</h1>
        <div className="summary">
          <div className="sum">
            <div className="l">Open value</div>
            <div className="v" data-testid="open-value">
              {totals ? money(totals.value) : "…"}
            </div>
          </div>
          <div className="sum">
            <div className="l">Expected revenue</div>
            <div className="v" data-testid="open-expected">
              {totals ? money(totals.expected) : "…"}
            </div>
          </div>
          <div className="sum">
            <div className="l">Late deals</div>
            <div className="v" data-testid="late-count" style={{ color: "var(--raspberry-text)" }}>
              {totals ? totals.late : "…"}
            </div>
          </div>
          <SearchBox value={filter} onChange={setFilter} placeholder="Search deals" delay={150} />
          <Button variant="primary" icon={<Plus size={16} strokeWidth={2.2} />} onClick={() => setAdding("new")}>
            New deal
          </Button>
        </div>
      </header>
      {board.data ? (
        <Board board={board.data} filter={filter} onAdd={setAdding} onOpen={(deal) => navigate(`/deals/${deal.id}`)} />
      ) : board.isError ? (
        <p className="notice error">The pipeline couldn't be loaded. Refresh the page to try again.</p>
      ) : (
        <p className="muted">Loading the pipeline…</p>
      )}
      <DealForm open={adding !== null} onOpenChange={(open) => !open && setAdding(null)} stage={adding ?? undefined} />
    </>
  );
}
