import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { api, errorMessage } from "../lib/api";
import { refresh } from "../lib/queryKeys";
import type { DeleteImpact } from "../lib/types";
import { Button } from "./Button";
import { Dialog } from "./Dialog";

export type DeletableKind = "organization" | "contact" | "deal";

type Props = {
  kind: DeletableKind;
  id: number;
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
};

const PATHS: Record<DeletableKind, string> = { organization: "organizations", contact: "contacts", deal: "deals" };

/**
 * Asks before deleting and says what will happen to linked records, from `delete-impact`.
 * An organization that still has contacts or deals can't be deleted: it says why and lists
 * them as links, with no Delete button (R-DEL-01).
 */
export function ConfirmDelete({ kind, id, name, open, onOpenChange, onDeleted }: Props) {
  const client = useQueryClient();
  const path = `/${PATHS[kind]}/${id}`;
  const impact = useQuery({
    queryKey: [PATHS[kind], "delete-impact", id],
    queryFn: () => api<DeleteImpact>(`${path}/delete-impact`),
    enabled: open,
    staleTime: 0,
    gcTime: 0,
  });
  const remove = useMutation({
    mutationFn: () => api<void>(path, { method: "DELETE" }),
    onSuccess: async () => {
      onOpenChange(false);
      onDeleted?.();
      await refresh(client, "delete");
    },
  });

  const blocked = impact.data && !impact.data.can_delete;

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={blocked ? `${name} can't be deleted` : `Delete ${name}?`}>
      {impact.isPending ? <p className="muted">Checking what's linked to it…</p> : null}
      {impact.isError ? <p className="notice error">{errorMessage(impact.error)}</p> : null}
      {impact.data ? (
        <div>
          <p className={blocked ? "notice warn" : "notice"}>{impact.data.message}</p>
          {blocked ? (
            <div className="form-grid" style={{ marginTop: 14 }}>
              {impact.data.contacts?.length ? (
                <div>
                  <strong>Contacts</strong>
                  <ul className="impact-list">
                    {impact.data.contacts.map((c) => (
                      <li key={c.id}>
                        <Link to={`/contacts/${c.id}`} onClick={() => onOpenChange(false)}>
                          {c.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {impact.data.deals?.length ? (
                <div>
                  <strong>Deals</strong>
                  <ul className="impact-list">
                    {impact.data.deals.map((d) => (
                      <li key={d.id}>
                        <Link to={`/deals/${d.id}`} onClick={() => onOpenChange(false)}>
                          {d.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="muted" style={{ marginBottom: 0 }}>
              This can't be undone.
            </p>
          )}
        </div>
      ) : null}
      {remove.isError ? <p className="notice error">{errorMessage(remove.error)}</p> : null}
      <div className="dialog-actions">
        <Button onClick={() => onOpenChange(false)}>{blocked ? "Close" : "Cancel"}</Button>
        {impact.data && !blocked ? (
          <Button variant="danger" onClick={() => remove.mutate()} disabled={remove.isPending}>
            {remove.isPending ? "Deleting…" : "Delete"}
          </Button>
        ) : null}
      </div>
    </Dialog>
  );
}
