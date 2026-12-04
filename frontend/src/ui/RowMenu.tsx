import * as Menu from "@radix-ui/react-dropdown-menu";
import { Ellipsis, Pencil, Trash } from "lucide-react";

type Props = { label: string; onEdit: () => void; onDelete: () => void };

/** The Edit / Delete menu on each table row (R-TBL-01). */
export function RowMenu({ label, onEdit, onDelete }: Props) {
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger className="icon-btn" aria-label={`Actions for ${label}`} onClick={(e) => e.stopPropagation()}>
        <Ellipsis size={18} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="menu" align="end" sideOffset={4} onClick={(e) => e.stopPropagation()}>
          <Menu.Item className="menu-item" onSelect={onEdit}>
            <Pencil size={15} /> Edit
          </Menu.Item>
          <Menu.Item className="menu-item danger" onSelect={onDelete}>
            <Trash size={15} /> Delete
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
