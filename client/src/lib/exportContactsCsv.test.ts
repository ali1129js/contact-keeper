import { describe, expect, it } from "vitest";
import { escapeCsvCell, formatContactsCsv } from "./exportContactsCsv";

describe("exportContactsCsv (CK-11)", () => {
  it("escapes commas, quotes, and newlines per RFC-4180", () => {
    expect(escapeCsvCell("Ada, Lovelace")).toBe('"Ada, Lovelace"');
    expect(escapeCsvCell('Say "hi"')).toBe('"Say ""hi"""');
    expect(escapeCsvCell("Line 1\nLine 2")).toBe('"Line 1\nLine 2"');
  });

  it("neutralizes spreadsheet formula prefixes", () => {
    expect(escapeCsvCell("=CMD()")).toBe("'=CMD()");
    expect(escapeCsvCell("+1234")).toBe("'+1234");
    expect(escapeCsvCell("-42")).toBe("'-42");
    expect(escapeCsvCell("@evil")).toBe("'@evil");
  });

  it("formats contacts with header and escaped rows", () => {
    const csv = formatContactsCsv([
      {
        name: "Ada, Lovelace",
        email: "ada@example.com",
        phone: "+49 30 1234",
        type: "professional",
        createdAt: "2026-12-22T10:00:00.000Z",
        updatedAt: "2026-12-22T10:00:00.000Z",
      },
    ]);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("name,email,phone,type,createdAt,updatedAt");
    expect(lines[1]).toBe(
      `"Ada, Lovelace",ada@example.com,'+49 30 1234,professional,2026-12-22T10:00:00.000Z,2026-12-22T10:00:00.000Z`,
    );
  });
});
