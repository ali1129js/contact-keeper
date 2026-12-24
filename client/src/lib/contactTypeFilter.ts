import type { Contact, ContactType } from "./types";

/** CK-18: the type filter choices. "all" keeps every contact. */
export type TypeFilter = "all" | ContactType;

export const TYPE_FILTERS: readonly TypeFilter[] = ["all", "personal", "professional"];

export const TYPE_FILTER_LABELS: Record<TypeFilter, string> = {
  all: "All",
  personal: "Personal",
  professional: "Professional",
};

/** Pure: keeps contacts of the chosen type, or all of them for "all". Does not mutate the input. */
export function filterByType<T extends Pick<Contact, "type">>(contacts: readonly T[], type: TypeFilter): T[] {
  if (type === "all") return [...contacts];
  return contacts.filter((c) => c.type === type);
}
