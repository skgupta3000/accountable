import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { errorMessage } from "../../lib/api";
import { toDateTimeLocal } from "../../lib/format";
import type { Activity } from "../../lib/types";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { Field } from "../../ui/Field";
import { SearchBox } from "../../ui/SearchBox";
import { useContactOptions } from "../contacts/api";
import { useDealOptions, useSaveActivity } from "./api";
import { TYPE_LABELS, TypeIcon } from "./TypeIcon";

/** Where the form was opened from: a contact page or a deal page. */
export type ActivityContext = {
  contact?: { id: number; name: string; organization_id: number };
  deal?: { id: number; name: string; organization_id: number; organization_name?: string };
};

const schema = z
  .object({
    type: z.enum(["note", "call", "email"]),
    description: z.string().trim().min(1, "Description is required."),
    occurred_at: z.string().min(1, "When it happened is required."),
    follow_up_date: z.string(),
    contact_id: z.string(),
    deal_id: z.string(),
  })
  .refine((v) => v.contact_id !== "" || v.deal_id !== "", {
    message: "Link the activity to a contact, a deal or both.",
    path: ["contact_id"],
  });
type Values = z.infer<typeof schema>;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  context: ActivityContext;
  activity?: Activity;
};

export function ActivityForm({ open, onOpenChange, context, activity }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={activity ? "Edit activity" : "Log activity"}>
      {open ? <Body context={context} activity={activity} onDone={() => onOpenChange(false)} /> : null}
    </Dialog>
  );
}

function Body({ context, activity, onDone }: { context: ActivityContext; activity?: Activity; onDone: () => void }) {
  const save = useSaveActivity();
  const [contactSearch, setContactSearch] = useState("");
  // Opened from a deal: that deal's organization's contacts come first (Concern 11).
  const preferOrg = context.deal?.organization_id ?? context.contact?.organization_id ?? null;
  const contacts = useContactOptions({ prefer_organization_id: preferOrg, q: contactSearch });
  const deals = useDealOptions(context.contact?.organization_id ?? context.deal?.organization_id ?? null);

  const { register, handleSubmit, formState, control, setValue, getValues } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: activity && activity.type !== "stage_change" ? activity.type : "note",
      description: activity?.description ?? "",
      occurred_at: toDateTimeLocal(activity?.occurred_at ?? new Date()),
      follow_up_date: activity?.follow_up_date ?? "",
      contact_id: String(activity ? (activity.contact_id ?? "") : (context.contact?.id ?? "")),
      deal_id: String(activity ? (activity.deal_id ?? "") : (context.deal?.id ?? "")),
    },
  });
  const errors = formState.errors;
  const chosenType = useWatch({ control, name: "type" });

  // Pickers load after the form opens; show the pre-filled choices once they're there.
  useEffect(() => {
    if (contacts.data) setValue("contact_id", getValues("contact_id"));
  }, [contacts.data, setValue, getValues]);
  useEffect(() => {
    if (deals.data) setValue("deal_id", getValues("deal_id"));
  }, [deals.data, setValue, getValues]);

  // Keep the chosen contact and deal in the lists even when a search or another organization hides them.
  const contactList = [...(contacts.data ?? [])];
  const keepContact =
    activity?.contact_id && activity.contact_name
      ? { id: activity.contact_id, name: activity.contact_name }
      : context.contact
        ? { id: context.contact.id, name: context.contact.name }
        : null;
  if (keepContact && !contactList.some((c) => c.id === keepContact.id)) {
    contactList.unshift({ ...keepContact, job_title: null, organization_id: -1, organization_name: "" });
  }
  const atOrg = contactList.filter((c) => preferOrg && c.organization_id === preferOrg);
  const elsewhere = contactList.filter((c) => !atOrg.includes(c));
  const dealList = [...(deals.data ?? [])];
  const keepDeal = activity?.deal_id && activity.deal_name ? { id: activity.deal_id, name: activity.deal_name } : context.deal;
  if (keepDeal && !dealList.some((d) => d.id === keepDeal.id)) dealList.unshift({ id: keepDeal.id, name: keepDeal.name });

  const submit = handleSubmit(async (values) => {
    const body = {
      type: values.type,
      description: values.description,
      occurred_at: new Date(values.occurred_at).toISOString(),
      follow_up_date: values.follow_up_date || null,
      contact_id: values.contact_id ? Number(values.contact_id) : null,
      deal_id: values.deal_id ? Number(values.deal_id) : null,
    };
    const saved = await save.mutateAsync({ id: activity?.id, body }).catch(() => null);
    if (saved) onDone();
  });

  const orgName = context.deal?.organization_name;

  return (
    <form onSubmit={submit} noValidate>
      <fieldset className="field wide" style={{ border: 0, padding: 0, margin: "0 0 14px" }}>
        <legend style={{ fontWeight: 500, fontSize: 13, marginBottom: 6 }}>Type</legend>
        <div className="type-picker">
          {(["note", "call", "email"] as const).map((t) => (
            <label key={t}>
              <input type="radio" value={t} {...register("type")} />
              <TypeIcon type={t} size={14} labelled={false} />
              {TYPE_LABELS[t]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="form-grid">
        <Field label={chosenType === "call" ? "What was said" : "Description"} required error={errors.description?.message} wide>
          {(p) => <textarea {...p} {...register("description")} autoFocus />}
        </Field>
        <Field label="When it happened" required error={errors.occurred_at?.message}>
          {(p) => <input {...p} {...register("occurred_at")} type="datetime-local" />}
        </Field>
        <Field label="Follow-up date" hint="Optional. Shows on the dashboard until it's done.">
          {(p) => <input {...p} {...register("follow_up_date")} type="date" />}
        </Field>
        <div className="field wide">
          <SearchBox value={contactSearch} onChange={setContactSearch} placeholder="Find a contact" />
        </div>
        <Field label="Contact" error={errors.contact_id?.message}>
          {(p) => (
            <select {...p} {...register("contact_id")}>
              <option value="">No contact</option>
              {atOrg.length ? (
                <optgroup label={orgName ? `At ${orgName}` : "At this organization"}>
                  {atOrg.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {elsewhere.length ? (
                <optgroup label={atOrg.length ? "Other organizations" : "Contacts"}>
                  {elsewhere.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.organization_name ? ` (${c.organization_name})` : ""}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
          )}
        </Field>
        <Field label="Deal">
          {(p) => (
            <select {...p} {...register("deal_id")}>
              <option value="">No deal</option>
              {dealList.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      {save.isError ? <p className="notice error">{errorMessage(save.error)}</p> : null}
      <div className="dialog-actions">
        <Button onClick={onDone}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={formState.isSubmitting}>
          {activity ? "Save changes" : "Log activity"}
        </Button>
      </div>
    </form>
  );
}
