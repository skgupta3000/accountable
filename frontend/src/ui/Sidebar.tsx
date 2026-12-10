import { Building, DollarSign, LayoutDashboard, Users, type LucideProps } from "lucide-react";
import { Link, NavLink } from "react-router";

/** The pipeline icon from mockup D: three columns, shortest on the right. */
function PipelineIcon({ size = 18, strokeWidth = 1.8, ...rest }: LucideProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...rest}
    >
      <rect x="3" y="3" width="5" height="18" rx="1" />
      <rect x="10" y="3" width="5" height="12" rx="1" />
      <rect x="17" y="3" width="4" height="8" rx="1" />
    </svg>
  );
}

export const SECTIONS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/organizations", label: "Organizations", icon: Building },
  { to: "/contacts", label: "Contacts", icon: Users },
  { to: "/deals", label: "Deals", icon: DollarSign },
  { to: "/pipeline", label: "Pipeline", icon: PipelineIcon },
] as const;

/** The left sidebar: logo, then the five sections (R-UI-04). */
export function Sidebar() {
  return (
    <aside className="sidebar">
      <Link to="/" className="brand" aria-label="Accountable home">
        <span className="logo" aria-hidden="true">
          A
        </span>
        Accountable
      </Link>
      <nav aria-label="Sections">
        {SECTIONS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}
          >
            <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
