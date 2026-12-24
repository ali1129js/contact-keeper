import { forwardRef } from "react";
import type { Contact } from "../lib/types";

export function filterContacts(contacts: Contact[], query: string): Contact[] {
  const q = query.trim().toLowerCase();
  if (!q) return contacts;
  return contacts.filter((c) => [c.name, c.email, c.phone].some((f) => f?.toLowerCase().includes(q)));
}

/** Forwards a ref so the "/" shortcut (CK-17) can focus the filter. */
export const ContactFilter = forwardRef<HTMLInputElement, { value: string; onChange: (v: string) => void }>(
  function ContactFilter({ value, onChange }, ref) {
    return (
      <input
        ref={ref}
        className="input"
        type="search"
        placeholder="Filter contacts..."
        aria-label="Filter contacts"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  },
);
