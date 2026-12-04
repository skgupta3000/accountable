import type { ButtonHTMLAttributes, ReactNode } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "normal" | "small";
  icon?: ReactNode;
};

export function Button({ variant = "secondary", size = "normal", icon, className = "", children, ...rest }: Props) {
  const classes = ["btn", `btn-${variant}`, size === "small" ? "btn-small" : "", className].filter(Boolean).join(" ");
  return (
    <button type="button" className={classes} {...rest}>
      {icon}
      {children}
    </button>
  );
}
