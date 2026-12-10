import type { ContactStatus } from "../../lib/types";
import { Badge } from "../../ui/Badge";

// Lead = Marigold, Qualified = Cerulean, Customer = Sea Green (R-BRAND-04). The dot is the
// brand color; the label uses a darker shade on a pale tint so it's readable.
export const STATUS_STYLE: Record<
  ContactStatus,
  { label: string; plural: string; color: string; text: string; tint: string }
> = {
  lead: { label: "Lead", plural: "Leads", color: "#FFC145", text: "#8F5E00", tint: "#FFF3D6" },
  qualified: { label: "Qualified", plural: "Qualified", color: "#118AB2", text: "#0B6F8F", tint: "#E1F1F7" },
  customer: { label: "Customer", plural: "Customers", color: "#06D6A0", text: "#037A5C", tint: "#DDF8EF" },
};

export function StatusBadge({ status }: { status: ContactStatus }) {
  const style = STATUS_STYLE[status];
  return (
    <Badge color={style.text} background={style.tint} dot={style.color}>
      {style.label}
    </Badge>
  );
}
