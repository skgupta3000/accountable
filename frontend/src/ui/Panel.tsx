import type { ReactNode } from "react";

type Props = { title?: ReactNode; meta?: ReactNode; className?: string; children: ReactNode; "aria-label"?: string };

/** A white rounded panel with no outline (R-BRAND-05). */
export function Panel({ title, meta, className = "", children, ...rest }: Props) {
  return (
    <section
      className={`panel ${className}`}
      aria-label={rest["aria-label"] ?? (typeof title === "string" ? title : undefined)}
    >
      {title || meta ? (
        <div className="panel-head">
          {title ? <h2>{title}</h2> : <span />}
          {meta ? <span className="meta">{meta}</span> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}
