import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { errorMessage } from "../../lib/api";
import type { Organization } from "../../lib/types";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { Field } from "../../ui/Field";
import { useIndustries, useSaveOrganization } from "./api";

const schema = z.object({
  name: z.string().trim().min(1, "Name is required."),
  website: z.string().trim(),
  industry: z.string().trim(),
  notes: z.string().trim(),
});
type Values = z.infer<typeof schema>;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organization?: Pick<Organization, "id" | "name" | "website" | "industry" | "notes">;
  onSaved?: (org: Organization) => void;
};

export function OrganizationForm({ open, onOpenChange, organization, onSaved }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={organization ? "Edit organization" : "New organization"}>
      {open ? <Body organization={organization} onDone={() => onOpenChange(false)} onSaved={onSaved} /> : null}
    </Dialog>
  );
}

function Body({ organization, onDone, onSaved }: { organization?: Props["organization"]; onDone: () => void; onSaved?: Props["onSaved"] }) {
  const save = useSaveOrganization();
  const industries = useIndustries();
  const { register, handleSubmit, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: organization?.name ?? "",
      website: organization?.website ?? "",
      industry: organization?.industry ?? "",
      notes: organization?.notes ?? "",
    },
  });
  const errors = formState.errors;

  const submit = handleSubmit(async (values) => {
    const body = {
      name: values.name,
      website: values.website || null,
      industry: values.industry || null,
      notes: values.notes || null,
    };
    const saved = await save.mutateAsync({ id: organization?.id, body }).catch(() => null);
    if (!saved) return; // the error is shown below the form
    onSaved?.(saved);
    onDone();
  });

  return (
    <form onSubmit={submit} noValidate>
      <div className="form-grid">
        <Field label="Name" required error={errors.name?.message} wide>
          {(p) => <input {...p} {...register("name")} autoFocus />}
        </Field>
        <Field label="Industry" hint="Pick one already in use, or type a new one">
          {(p) => <input {...p} {...register("industry")} list="industry-options" autoComplete="off" />}
        </Field>
        <Field label="Website">
          {(p) => <input {...p} {...register("website")} placeholder="https://" />}
        </Field>
        <Field label="Notes" wide>
          {(p) => <textarea {...p} {...register("notes")} />}
        </Field>
      </div>
      <datalist id="industry-options">
        {(industries.data ?? []).map((i) => (
          <option key={i} value={i} />
        ))}
      </datalist>
      {save.isError ? <p className="notice error">{errorMessage(save.error)}</p> : null}
      <div className="dialog-actions">
        <Button onClick={onDone}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={formState.isSubmitting}>
          {organization ? "Save changes" : "Add organization"}
        </Button>
      </div>
    </form>
  );
}
