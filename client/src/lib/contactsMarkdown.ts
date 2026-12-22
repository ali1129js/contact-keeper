import type { Contact } from "./types";

export type MarkdownContact = Pick<Contact, "name" | "email" | "phone" | "type">;

export function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
}

export function formatContactsMarkdown(contacts: readonly MarkdownContact[]): string {
  const lines = [
    "| Name | Email | Phone | Type |",
    "| --- | --- | --- | --- |",
  ];
  for (const contact of contacts) {
    lines.push(
      `| ${escapeMarkdownCell(contact.name)} | ${escapeMarkdownCell(contact.email ?? "")} | ${escapeMarkdownCell(contact.phone ?? "")} | ${escapeMarkdownCell(contact.type)} |`
    );
  }
  return lines.join("\n");
}
