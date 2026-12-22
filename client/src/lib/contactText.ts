import type { Contact } from "./types";

export function formatContactText(
  contact: Pick<Contact, "name" | "email" | "phone" | "type">
): string {
  const lines = [`Name: ${contact.name.trim()}`];
  const email = contact.email?.trim();
  if (email) lines.push(`Email: ${email}`);
  const phone = contact.phone?.trim();
  if (phone) lines.push(`Phone: ${phone}`);
  lines.push(`Type: ${contact.type}`);
  return lines.join("\n");
}
