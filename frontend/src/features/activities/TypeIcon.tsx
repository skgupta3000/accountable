import { ArrowRight, Mail, Phone, StickyNote } from "lucide-react";
import type { ActivityType } from "../../lib/types";

const ICONS = { call: Phone, email: Mail, note: StickyNote, stage_change: ArrowRight };
export const TYPE_LABELS: Record<ActivityType, string> = {
  note: "Note",
  call: "Call",
  email: "Email",
  stage_change: "Stage change",
};

/** A tinted icon by activity type (R-DASH-08, R-REC-04). */
export function TypeIcon({
  type,
  size = 16,
  labelled = true,
}: {
  type: ActivityType;
  size?: number;
  labelled?: boolean;
}) {
  const Icon = ICONS[type];
  return (
    <span
      className={`type-icon ${type}`}
      title={labelled ? TYPE_LABELS[type] : undefined}
      aria-hidden={labelled ? undefined : true}
    >
      <Icon size={size} aria-hidden="true" />
      {labelled ? <span className="visually-hidden">{TYPE_LABELS[type]}</span> : null}
    </span>
  );
}
