import { CircleExclamationPoint } from "lucide-react";
import type { Stage } from "../../lib/types";
import { Badge } from "../../ui/Badge";
import { stageInfo } from "./stages";

export function StageBadge({ stage }: { stage: Stage }) {
  const info = stageInfo(stage);
  if (stage === "won")
    return (
      <Badge color="#fff" background={info.color}>
        {info.label}
      </Badge>
    );
  return (
    <Badge color={info.text} background={info.tint} dot={info.color}>
      {info.label}
    </Badge>
  );
}

/** Raspberry "Late" badge, for open deals past their close date (R-TBL-05). */
export function LateBadge({ children = "Late" }: { children?: React.ReactNode }) {
  return (
    <span className="badge badge-alert">
      <CircleExclamationPoint size={12} strokeWidth={2.4} aria-hidden="true" />
      {children}
    </span>
  );
}
