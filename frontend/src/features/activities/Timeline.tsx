import { Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { errorMessage } from "../../lib/api";
import { dateTime, shortDate } from "../../lib/format";
import type { Activity } from "../../lib/types";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { EmptyState } from "../../ui/EmptyState";
import { Panel } from "../../ui/Panel";
import { RowMenu } from "../../ui/RowMenu";
import { useToast } from "../../ui/Toast";
import { stageInfo } from "../deals/stages";
import { ActivityForm, type ActivityContext } from "./ActivityForm";
import { useDeleteActivity, useSaveActivity } from "./api";
import "./activities.css";
import { TypeIcon } from "./TypeIcon";

type Props = { activities: Activity[]; context: ActivityContext; showing: "contact" | "deal" };

/**
 * Everything that happened with a contact or deal, newest first (R-REC-04). Notes, calls and
 * emails can be edited and deleted; stage changes are a compact read-only line (Concern 5).
 */
export function Timeline({ activities, context, showing }: Props) {
  const [editing, setEditing] = useState<Activity | "new" | null>(null);
  const [deleting, setDeleting] = useState<Activity | null>(null);

  return (
    <Panel
      title="Timeline"
      meta={
        <Button size="small" icon={<Plus size={14} />} onClick={() => setEditing("new")}>
          Log activity
        </Button>
      }
    >
      {activities.length ? (
        <ol className="timeline" aria-label="Timeline">
          {activities.map((a) =>
            a.type === "stage_change" ? (
              <StageLine key={a.id} activity={a} />
            ) : (
              <Entry
                key={a.id}
                activity={a}
                showing={showing}
                onEdit={() => setEditing(a)}
                onDelete={() => setDeleting(a)}
              />
            ),
          )}
        </ol>
      ) : (
        <EmptyState title="Nothing logged yet.">Log a note, call or email to start the timeline.</EmptyState>
      )}
      <ActivityForm
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        activity={editing && editing !== "new" ? editing : undefined}
        context={context}
      />
      {deleting ? <DeleteActivity activity={deleting} onClose={() => setDeleting(null)} /> : null}
    </Panel>
  );
}

function StageLine({ activity }: { activity: Activity }) {
  const from = activity.from_stage ? stageInfo(activity.from_stage) : null;
  const to = activity.to_stage ? stageInfo(activity.to_stage) : null;
  return (
    <li className="stage-line" data-type="stage_change">
      <TypeIcon type="stage_change" size={13} />
      <span className="entry-main">
        Moved from{" "}
        <strong>
          <span className="stage-dot" style={{ background: from?.color }} aria-hidden="true" />
          {from?.label}
        </strong>{" "}
        to{" "}
        <strong>
          <span className="stage-dot" style={{ background: to?.color }} aria-hidden="true" />
          {to?.label}
        </strong>
      </span>
      <span className="muted" style={{ fontSize: 12.5 }}>
        {dateTime(activity.occurred_at)}
      </span>
    </li>
  );
}

function Entry({
  activity,
  showing,
  onEdit,
  onDelete,
}: {
  activity: Activity;
  showing: "contact" | "deal";
  onEdit: () => void;
  onDelete: () => void;
}) {
  const other =
    showing === "contact"
      ? activity.deal_id && { to: `/deals/${activity.deal_id}`, name: activity.deal_name }
      : activity.contact_id && { to: `/contacts/${activity.contact_id}`, name: activity.contact_name };
  return (
    <li data-type={activity.type}>
      <TypeIcon type={activity.type} />
      <div className="entry-main">
        <div className="entry-text">{activity.description}</div>
        <div className="entry-sub">
          <span>{dateTime(activity.occurred_at)}</span>
          {other ? (
            <span>
              · <Link to={other.to}>{other.name}</Link>
            </span>
          ) : null}
          {activity.follow_up_date ? <FollowUp activity={activity} /> : null}
        </div>
      </div>
      <RowMenu label={activity.description} onEdit={onEdit} onDelete={onDelete} />
    </li>
  );
}

/** The follow-up date with a checkbox to mark it done. */
export function FollowUp({ activity }: { activity: Activity }) {
  const save = useSaveActivity();
  const notify = useToast();
  // Ticks at once; goes back if the change can't be saved, and follows the saved value.
  const [done, setDone] = useState(activity.follow_up_done);
  const [savedDone, setSavedDone] = useState(activity.follow_up_done);
  if (activity.follow_up_done !== savedDone) {
    setSavedDone(activity.follow_up_done);
    setDone(activity.follow_up_done);
  }
  const state = done ? "done" : activity.overdue ? "overdue" : "";
  return (
    <label className={`follow-up ${state}`}>
      <input
        type="checkbox"
        checked={done}
        aria-label={`Follow-up done: ${activity.description}`}
        onChange={(e) => {
          const next = e.target.checked;
          setDone(next);
          save.mutate(
            { id: activity.id, body: { follow_up_done: next } },
            {
              onError: (error) => {
                setDone(!next);
                notify(errorMessage(error), "error");
              },
            },
          );
        }}
      />
      {activity.overdue && !done ? "Overdue · " : "Follow up "}
      {shortDate(activity.follow_up_date!)}
    </label>
  );
}

function DeleteActivity({ activity, onClose }: { activity: Activity; onClose: () => void }) {
  const remove = useDeleteActivity();
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Delete this activity?"
      description={activity.description}
    >
      <p className="muted" style={{ margin: 0 }}>
        This can't be undone.
      </p>
      {remove.isError ? <p className="notice error">{errorMessage(remove.error)}</p> : null}
      <div className="dialog-actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="danger"
          disabled={remove.isPending}
          onClick={() => remove.mutate(activity.id, { onSuccess: onClose })}
        >
          Delete
        </Button>
      </div>
    </Dialog>
  );
}
