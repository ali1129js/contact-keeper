import { describe, expect, it } from "vitest";
import { parseContactsJson, planContactImport } from "./importContacts";

describe("importContacts (CK-10)", () => {
  it("parses CK-06 export envelopes and plain arrays while reporting invalid rows", () => {
    const envelope = JSON.stringify({
      version: 1,
      exportedAt: "2026-12-22T12:00:00.000Z",
      contacts: [
        { name: "Ada Lovelace", email: "ada@example.com", phone: "555-0100", type: "professional" },
        { name: "", email: "missing-name@example.com", type: "personal" },
        { name: "Bad Email", email: "not-an-email", type: "personal" },
        { name: "Grace Hopper", type: "personal" },
      ],
    });

    const parsed = parseContactsJson(envelope);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.valid).toEqual([
      { name: "Ada Lovelace", email: "ada@example.com", phone: "555-0100", type: "professional" },
      { name: "Grace Hopper", type: "personal" },
    ]);
    expect(parsed.data.invalid).toHaveLength(2);

    const arrayParsed = parseContactsJson(JSON.stringify([{ name: "Linus", phone: "555-1234" }]));
    expect(arrayParsed.ok).toBe(true);
    if (arrayParsed.ok) {
      expect(arrayParsed.data.valid).toEqual([{ name: "Linus", phone: "555-1234", type: "personal" }]);
    }
  });

  it("rejects invalid JSON, wrong shapes, and unsupported future versions", () => {
    expect(parseContactsJson("{oops").ok).toBe(false);
    expect(parseContactsJson(JSON.stringify({ version: 9, contacts: [] })).ok).toBe(false);
    expect(parseContactsJson(JSON.stringify({ hello: "world" })).ok).toBe(false);
  });

  it("skips duplicates against existing contacts and within the same file", () => {
    const parsed = parseContactsJson(
      JSON.stringify([
        { name: "Ada Duplicate Email", email: "ADA@example.com", type: "professional" },
        { name: "Bob Phone", phone: "555 0199", type: "personal" },
        { name: "New Person", email: "new@example.com", type: "personal" },
        { name: "New Person Again", email: "NEW@example.com", type: "personal" },
      ]),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const plan = planContactImport(parsed.data, [
      { name: "Ada Lovelace", email: "ada@example.com" },
      { name: "Bob Phone", phone: "555-0199".replace("-", "") },
    ]);

    expect(plan.toImport).toEqual([
      { name: "New Person", email: "new@example.com", type: "personal" },
    ]);
    expect(plan.duplicates).toHaveLength(3);
  });
});
