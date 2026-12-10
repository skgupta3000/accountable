import { errorMessage } from "../lib/api";
import { Button } from "./Button";

type Props = { error: unknown; submitting: boolean; submitLabel: string; onCancel: () => void };

/** The end of a form in a dialog: why saving failed, if it did, then Cancel and the submit button. */
export function FormActions({ error, submitting, submitLabel, onCancel }: Props) {
  return (
    <>
      {error ? <p className="notice error">{errorMessage(error)}</p> : null}
      <div className="dialog-actions">
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={submitting}>
          {submitLabel}
        </Button>
      </div>
    </>
  );
}
