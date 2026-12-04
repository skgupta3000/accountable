import type { ReactNode } from "react";

type Props = { color?: string; background?: string; dot?: string; children: ReactNode; title?: string };

/** A small pill. `dot` adds a dot in a brand color before the label. */
export function Badge({ color, background, dot, children, title }: Props) {
  return (
    <span className="badge" style={{ color, background }} title={title}>
      {dot ? <span className="dot" style={{ background: dot }} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export function AlertBadge({ children }: { children: ReactNode }) {
  return <span className="badge badge-alert">{children}</span>;
}
