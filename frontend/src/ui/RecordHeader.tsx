import { Pencil, Trash } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "./Button";
import { PageHeader } from "./PageHeader";

type Props = {
  section: { to: string; label: string };
  title: string;
  sub?: ReactNode;
  onEdit: () => void;
  onDelete: () => void;
  extra?: ReactNode;
};

/** A record page's header: back to its table, the name, Edit and Delete. */
export function RecordHeader({ section, title, sub, onEdit, onDelete, extra }: Props) {
  return (
    <PageHeader
      crumb={<Link to={section.to}>{section.label}</Link>}
      title={title}
      sub={sub}
      actions={
        <>
          {extra}
          <Button icon={<Pencil size={15} />} onClick={onEdit}>
            Edit
          </Button>
          <Button variant="ghost" icon={<Trash size={15} />} onClick={onDelete}>
            Delete
          </Button>
        </>
      }
    />
  );
}
