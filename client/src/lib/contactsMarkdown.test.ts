import { describe, expect, it } from "vitest";
import { escapeMarkdownCell, formatContactsMarkdown } from "./contactsMarkdown";

describe("formatContactsMarkdown", () => {
  it("formats contacts as a Markdown table", () => {
    const md = formatContactsMarkdown([
      { name: "Ada Lovelace", email: "ada@example.com", phone: "555-0100", type: "professional" },
      { name: "Grace Hopper", type: "personal" },
    ]);
    expect(md).toBe(
      [
        "| Name | Email | Phone | Type |",
        "| --- | --- | --- | --- |",
        "| Ada Lovelace | ada@example.com | 555-0100 | professional |",
        "| Grace Hopper |  |  | personal |",
      ].join("\n")
    );
  });

  it("renders header-only table for empty list", () => {
    expect(formatContactsMarkdown([])).toBe(
      "| Name | Email | Phone | Type |\n| --- | --- | --- | --- |"
    );
  });

  it("escapes pipes and newlines in cells", () => {
    expect(escapeMarkdownCell("A | B\nC\r\nD")).toBe("A \\| B C D");
    const md = formatContactsMarkdown([
      { name: "Ada | Ops\nLead", email: "ada|1@example.com", phone: "123\n456", type: "professional" },
    ]);
    expect(md).toContain("| Ada \\| Ops Lead | ada\\|1@example.com | 123 456 | professional |");
  });
});
