import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, query } from "../../lib/api";
import { keys } from "../../lib/queryKeys";
import type { Contact, ContactOption, ContactRecord, ContactStatus, ListResponse } from "../../lib/types";
import { useSave } from "../../lib/useSave";
import type { ListParams } from "../../ui/useListParams";

export type ContactInput = {
  name: string;
  organization_id: number;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  status: ContactStatus;
};

export function useContacts(params: ListParams) {
  return useQuery({
    queryKey: keys.contactList(params),
    queryFn: ({ signal }) =>
      api<ListResponse<Contact>>(
        `/contacts${query({ q: params.q, sort: params.sort, dir: params.dir, page: params.page, ...params.filters })}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
  });
}

export function useContact(id: number) {
  return useQuery({
    queryKey: keys.contact(id),
    queryFn: ({ signal }) => api<ContactRecord>(`/contacts/${id}`, { signal }),
    enabled: id > 0,
  });
}

export type OptionsQuery = { organization_id?: number | null; prefer_organization_id?: number | null; q?: string };

/** A short list of contacts for pickers (R-API-08). */
export function useContactOptions(options: OptionsQuery, enabled = true) {
  return useQuery({
    queryKey: keys.contactOptions(options),
    queryFn: ({ signal }) => api<ContactOption[]>(`/contacts/options${query({ ...options, limit: 200 })}`, { signal }),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useSaveContact() {
  return useSave<Partial<ContactInput>, Contact>("/contacts", "contact");
}
