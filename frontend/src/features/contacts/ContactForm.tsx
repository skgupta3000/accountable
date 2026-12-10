import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { countOf } from "../../lib/format";
import type { Contact, ContactRecord, ContactStatus } from "../../lib/types";
import { Dialog } from "../../ui/Dialog";
import { Field } from "../../ui/Field";
import { FormActions } from "../../ui/FormActions";
import { useOrganizationOptions } from "../organizations/api";
import { useContact, useSaveContact } from "./api";
import { STATUS_STYLE } from "./StatusBadge";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const schema = z.object({
  name: z.string().trim().min(1, "Name is required."),
  organization_id: z.string().min(1, "Organization is required."),
  job_title: z.string().trim(),
  email: z
    .string()
    .trim()
    .refine((v) => v === "" || EMAIL.test(v), "Enter a valid email address, like name@company.com."),
  phone: z.string().trim(),
  status: z.enum(["lead", "qualified", "customer"]),
});
type Values = z.infer<typeof schema>;

type FormContact = Pick<Contact, "id" | "name" | "organization_id" | "job_title" | "email" | "phone" | "status">;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact?: FormContact;
  organizationId?: number; // pre-filled when opened from an organization page
  status?: ContactStatus;
  onSaved?: (contact: Contact) => void;
};

export function ContactForm({ open, onOpenChange, ...rest }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={rest.contact ? "Edit contact" : "New contact"}>
      {open ? <Body {...rest} onDone={() => onOpenChange(false)} /> : null}
    </Dialog>
  );
}

/** The form's values for an existing contact, or for a new one with what's known already. */
function startingValues(contact?: FormContact, organizationId?: number, status?: ContactStatus): Values {
  if (contact) {
    return {
      name: contact.name,
      organization_id: String(contact.organization_id),
      job_title: contact.job_title ?? "",
      email: contact.email ?? "",
      phone: contact.phone ?? "",
      status: contact.status,
    };
  }
  const organization_id = String(organizationId ?? "");
  return { name: "", organization_id, job_title: "", email: "", phone: "", status: status ?? "lead" };
}

/** What the API is sent: empty optional fields become null. */
function toRequest(values: Values) {
  return {
    name: values.name,
    organization_id: Number(values.organization_id),
    job_title: values.job_title || null,
    email: values.email || null,
    phone: values.phone || null,
    status: values.status,
  };
}

/** The deals that lose this contact as main contact if they move to `chosenOrg` (Concern 6). */
function dealsLosingContact(contact: FormContact | undefined, record: ContactRecord | undefined, chosenOrg: number) {
  if (!contact || !record || !chosenOrg || chosenOrg === contact.organization_id) return [];
  return record.deals.filter((d) => d.contact_id === contact.id && d.organization_id !== chosenOrg);
}

function Body({
  contact,
  organizationId,
  status,
  onSaved,
  onDone,
}: Omit<Props, "open" | "onOpenChange"> & { onDone: () => void }) {
  const save = useSaveContact();
  const organizations = useOrganizationOptions();
  // Their deals, to warn which ones lose them as main contact if they move (Concern 6).
  const record = useContact(contact?.id ?? 0);
  const { register, handleSubmit, formState, control, setValue, getValues } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: startingValues(contact, organizationId, status),
  });
  const errors = formState.errors;
  // The organization list loads after the form opens; show the pre-filled choice once it's there.
  useEffect(() => {
    if (organizations.data) setValue("organization_id", getValues("organization_id"));
  }, [organizations.data, setValue, getValues]);
  const chosenOrg = Number(useWatch({ control, name: "organization_id" }));
  const losing = dealsLosingContact(contact, record.data, chosenOrg);

  const submit = handleSubmit(async (values) => {
    const saved = await save.mutateAsync({ id: contact?.id, body: toRequest(values) }).catch(() => null);
    if (!saved) return;
    onSaved?.(saved);
    onDone();
  });

  return (
    <form onSubmit={submit} noValidate>
      <div className="form-grid">
        <Field label="Name" required error={errors.name?.message} wide>
          {(p) => <input {...p} {...register("name")} />}
        </Field>
        <Field label="Organization" required error={errors.organization_id?.message}>
          {(p) => (
            <select {...p} {...register("organization_id")}>
              <option value="">Choose an organization</option>
              {(organizations.data ?? []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Status">
          {(p) => (
            <select {...p} {...register("status")}>
              {(Object.keys(STATUS_STYLE) as ContactStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_STYLE[s].label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Job title">{(p) => <input {...p} {...register("job_title")} />}</Field>
        <Field label="Phone">{(p) => <input {...p} {...register("phone")} type="tel" />}</Field>
        <Field label="Email" error={errors.email?.message} wide>
          {(p) => <input {...p} {...register("email")} type="email" />}
        </Field>
      </div>
      {losing.length ? (
        <div className="notice warn" role="alert" style={{ marginTop: 16 }}>
          Moving {contact!.name} to another organization removes them as main contact on{" "}
          {countOf(losing.length, "deal", "deals")}: {losing.map((d) => d.name).join(", ")}.
        </div>
      ) : null}
      <FormActions
        error={save.error}
        submitting={formState.isSubmitting}
        submitLabel={contact ? "Save changes" : "Add contact"}
        onCancel={onDone}
      />
    </form>
  );
}
