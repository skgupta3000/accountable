import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { errorMessage } from "../../lib/api";
import { centsToDollars, dollarsToCents } from "../../lib/format";
import type { Deal, Stage } from "../../lib/types";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { Field } from "../../ui/Field";
import { useContactOptions } from "../contacts/api";
import { useOrganizationOptions } from "../organizations/api";
import { useSaveDeal } from "./api";
import { STAGES, usualProbability } from "./stages";

const schema = z.object({
  name: z.string().trim().min(1, "Name is required."),
  organization_id: z.string().min(1, "Organization is required."),
  contact_id: z.string(),
  stage: z.enum(["new", "qualified", "proposal", "negotiation", "won", "lost"]),
  value: z
    .string()
    .trim()
    .min(1, "Value is required.")
    .refine((v) => dollarsToCents(v) !== null, "Enter the value in dollars, like 12,500."),
  probability: z
    .string()
    .trim()
    .refine((v) => /^\d{1,3}$/.test(v) && Number(v) <= 100, "Probability must be a whole number from 0 to 100."),
  close_date: z.string(),
});
type Values = z.infer<typeof schema>;

export type DealFormDeal = Pick<
  Deal,
  "id" | "name" | "organization_id" | "contact_id" | "stage" | "value" | "probability" | "close_date"
>;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deal?: DealFormDeal;
  organizationId?: number;
  contactId?: number;
  stage?: Stage; // set when adding from a pipeline column
  onSaved?: (deal: Deal) => void;
};

export function DealForm({ open, onOpenChange, ...rest }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={rest.deal ? "Edit deal" : "New deal"}>
      {open ? <Body {...rest} onDone={() => onOpenChange(false)} /> : null}
    </Dialog>
  );
}

function Body({ deal, organizationId, contactId, stage, onSaved, onDone }: Omit<Props, "open" | "onOpenChange"> & { onDone: () => void }) {
  const save = useSaveDeal();
  const organizations = useOrganizationOptions();
  const startStage = deal?.stage ?? stage ?? "new";
  const { register, handleSubmit, formState, control, setValue, getValues } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: deal?.name ?? "",
      organization_id: String(deal?.organization_id ?? organizationId ?? ""),
      contact_id: String(deal?.contact_id ?? contactId ?? ""),
      stage: startStage,
      value: deal ? centsToDollars(deal.value) : "",
      probability: String(deal?.probability ?? usualProbability(startStage)),
      close_date: deal?.close_date ?? "",
    },
  });
  const errors = formState.errors;
  const orgId = Number(useWatch({ control, name: "organization_id" })) || null;
  // Only people at the chosen organization can be the main contact (R-FORM-02).
  const contacts = useContactOptions({ organization_id: orgId }, Boolean(orgId));
  const contactOptions = orgId && contacts.data?.every((c) => c.organization_id === orgId) ? contacts.data : [];

  // Both lists load after the form opens; show the pre-filled choices once they're there.
  useEffect(() => {
    if (organizations.data) setValue("organization_id", getValues("organization_id"));
  }, [organizations.data, setValue, getValues]);
  useEffect(() => {
    if (contactOptions?.length) setValue("contact_id", getValues("contact_id"));
  }, [contactOptions, setValue, getValues]);

  const organizationField = register("organization_id", {
    onChange: () => setValue("contact_id", ""), // a contact from the old organization doesn't work here
  });
  const stageField = register("stage", {
    // Changing stage fills in its usual probability; a number typed afterwards is kept (C8).
    onChange: () => setValue("probability", String(usualProbability(getValues("stage")))),
  });

  const submit = handleSubmit(async (values) => {
    const body = {
      name: values.name,
      organization_id: Number(values.organization_id),
      contact_id: values.contact_id ? Number(values.contact_id) : null,
      stage: values.stage,
      value: dollarsToCents(values.value)!,
      probability: Number(values.probability),
      close_date: values.close_date || null,
    };
    const saved = await save.mutateAsync({ id: deal?.id, body }).catch(() => null);
    if (!saved) return;
    onSaved?.(saved);
    onDone();
  });

  return (
    <form onSubmit={submit} noValidate>
      <div className="form-grid">
        <Field label="Name" required error={errors.name?.message} wide>
          {(p) => <input {...p} {...register("name")} autoFocus />}
        </Field>
        <Field label="Organization" required error={errors.organization_id?.message}>
          {(p) => (
            <select {...p} {...organizationField}>
              <option value="">Choose an organization</option>
              {(organizations.data ?? []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Main contact" hint={orgId ? undefined : "Choose an organization first"}>
          {(p) => (
            <select {...p} {...register("contact_id")} disabled={!orgId}>
              <option value="">No main contact</option>
              {(contactOptions ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.job_title ? `, ${c.job_title}` : ""}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Value (US dollars)" required error={errors.value?.message}>
          {(p) => (
            <div className="money-input">
              <span aria-hidden="true">$</span>
              <input {...p} {...register("value")} inputMode="decimal" className="mono" placeholder="0" />
            </div>
          )}
        </Field>
        <Field label="Stage">
          {(p) => (
            <select {...p} {...stageField}>
              {STAGES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Probability of close (%)" error={errors.probability?.message}>
          {(p) => <input {...p} {...register("probability")} inputMode="numeric" className="mono" />}
        </Field>
        <Field label="Close date" hint="Expected, or actual once Won or Lost">
          {(p) => <input {...p} {...register("close_date")} type="date" />}
        </Field>
      </div>
      {save.isError ? <p className="notice error">{errorMessage(save.error)}</p> : null}
      <div className="dialog-actions">
        <Button onClick={onDone}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={formState.isSubmitting}>
          {deal ? "Save changes" : "Add deal"}
        </Button>
      </div>
    </form>
  );
}
