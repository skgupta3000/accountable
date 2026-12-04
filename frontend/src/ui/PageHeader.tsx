import type { ReactNode } from "react";

type Props = { title: string; sub?: ReactNode; crumb?: ReactNode; actions?: ReactNode };

/** Page title on the left, the page's main action on the right (R-UI-05). */
export function PageHeader({ title, sub, crumb, actions }: Props) {
  return (
    <header className="page-header">
      <div>
        {crumb ? <div className="crumb">{crumb}</div> : null}
        <h1>{title}</h1>
        {sub ? <div className="sub">{sub}</div> : null}
      </div>
      {actions ? <div className="actions">{actions}</div> : null}
    </header>
  );
}
