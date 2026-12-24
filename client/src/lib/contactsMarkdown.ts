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

/** CK-19: file name of the Markdown download for the contacts currently shown. */
export const VISIBLE_MARKDOWN_FILENAME = "contact-keeper-visible.md";

/** CK-19: saves the same Markdown table that "Copy as Markdown" copies as a .md file. */
export function downloadContactsMarkdown(
  contacts: readonly MarkdownContact[],
  filename: string = VISIBLE_MARKDOWN_FILENAME
): void {
  const blob = new Blob([`${formatContactsMarkdown(contacts)}\n`], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
