import { useId, type ReactNode } from "react";

type Props = {
  label: string;
  required?: boolean;
  error?: string;
  hint?: ReactNode;
  wide?: boolean;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode;
};

/** A labelled form field with its error underneath, in plain words (R-FORM-01). */
export function Field({ label, required, error, hint, wide, children }: Props) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className={`field${wide ? " wide" : ""}`}>
      <label htmlFor={id}>
        {label}
        {required ? (
          <span className="required" aria-hidden="true">
            *
          </span>
        ) : null}
        {required ? <span className="visually-hidden"> (required)</span> : null}
      </label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": error ? errorId : undefined })}
      {error ? (
        <span className="error" id={errorId} role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="hint">{hint}</span>
      ) : null}
    </div>
  );
}
