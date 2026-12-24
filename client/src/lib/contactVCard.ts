import type { Contact } from "./types";

type VCardContact = Pick<Contact, "name" | "email" | "phone" | "type">;

/** CK-22: escapes a vCard 3.0 text value (backslash, comma, semicolon and line breaks). */
export function escapeVCardValue(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

/**
 * CK-22: splits a display name into the vCard N parts. The last word is the family name,
 * everything before it the given name. A single word goes into the given-name part.
 */
export function splitVCardName(name: string): { family: string; given: string } {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return { family: "", given: words[0] ?? "" };
  return { family: words[words.length - 1]!, given: words.slice(0, -1).join(" ") };
}

/** CK-22: builds a vCard 3.0 file for one contact, with CRLF line endings. */
export function contactToVCard(contact: VCardContact): string {
  const name = contact.name.trim();
  const { family, given } = splitVCardName(name);
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${escapeVCardValue(family)};${escapeVCardValue(given)};;;`,
    `FN:${escapeVCardValue(name)}`,
  ];
  const email = contact.email?.trim();
  if (email) lines.push(`EMAIL:${escapeVCardValue(email)}`);
  const phone = contact.phone?.trim();
  if (phone) lines.push(`TEL:${escapeVCardValue(phone)}`);
  lines.push(`CATEGORIES:${contact.type}`, "END:VCARD");
  return lines.map((line) => `${line}\r\n`).join("");
}

/** CK-22: file name for one contact, e.g. "ada-quill.vcf". Falls back to contact.vcf. */
export function vCardFileName(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "contact"}.vcf`;
}

/** CK-22: saves one contact as a .vcf file in the browser. */
export function downloadContactVCard(contact: VCardContact): void {
  const blob = new Blob([contactToVCard(contact)], { type: "text/vcard;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = vCardFileName(contact.name);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
