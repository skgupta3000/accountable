// Stage order, colors and usual probabilities (R-DATA-05, R-BRAND-03, Concern 1).
import type { Stage } from "../../lib/types";

export type StageInfo = {
  id: Stage;
  label: string;
  color: string; // the brand color, for dots, bars and charts
  text: string; // a shade readable as text on white or on `tint`
  tint: string; // a pale background for badges
  probability: number;
  open: boolean;
};

export const STAGES: StageInfo[] = [
  { id: "new", label: "New", color: "#06D6A0", text: "#037A5C", tint: "#DDF8EF", probability: 10, open: true },
  {
    id: "qualified",
    label: "Qualified",
    color: "#FFC145",
    text: "#8F5E00",
    tint: "#FFF3D6",
    probability: 25,
    open: true,
  },
  {
    id: "proposal",
    label: "Proposal",
    color: "#F78C6B",
    text: "#B4492A",
    tint: "#FDE6DE",
    probability: 50,
    open: true,
  },
  {
    id: "negotiation",
    label: "Negotiation",
    color: "#118AB2",
    text: "#0B6F8F",
    tint: "#E1F1F7",
    probability: 75,
    open: true,
  },
  { id: "won", label: "Won", color: "#073B4C", text: "#073B4C", tint: "#DCE4E7", probability: 100, open: false },
  { id: "lost", label: "Lost", color: "#8A9EA5", text: "#4F6168", tint: "#E8EDEF", probability: 0, open: false },
];

export const OPEN_STAGES = STAGES.filter((s) => s.open);

const BY_ID = Object.fromEntries(STAGES.map((s) => [s.id, s])) as Record<Stage, StageInfo>;

export function stageInfo(stage: Stage): StageInfo {
  return BY_ID[stage];
}

export function usualProbability(stage: Stage): number {
  return BY_ID[stage].probability;
}

export function isOpen(stage: Stage): boolean {
  return BY_ID[stage].open;
}

/** Late: still open and past its close date (R-RULE-05). `today` is a local "YYYY-MM-DD". */
export function isLate(stage: Stage, closeDate: string | null, today: string): boolean {
  return isOpen(stage) && closeDate !== null && closeDate < today;
}
