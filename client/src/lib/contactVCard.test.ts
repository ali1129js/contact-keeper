import { describe, expect, it } from "vitest";
import { contactToVCard, escapeVCardValue, splitVCardName, vCardFileName } from "./contactVCard";

const CRLF = "\r\n";

describe("contactToVCard (CK-22)", () => {
  it("builds a vCard 3.0 with FN, N, EMAIL, TEL and CATEGORIES, using CRLF", () => {
    const vcf = contactToVCard({
      name: "Ada Quill",
      email: "ada@example.com",
      phone: "555-0101",
      type: "professional",
    });
    expect(vcf).toBe(
      [
        "BEGIN:VCARD",
        "VERSION:3.0",
        "N:Quill;Ada;;;",
        "FN:Ada Quill",
        "EMAIL:ada@example.com",
        "TEL:555-0101",
        "CATEGORIES:professional",
        "END:VCARD",
        "",
      ].join(CRLF),
    );
  });

  it("leaves out EMAIL and TEL when they are missing or blank", () => {
    const vcf = contactToVCard({ name: "Bo", email: "", type: "personal" });
    expect(vcf).not.toContain("EMAIL");
    expect(vcf).not.toContain("TEL");
    expect(vcf).toContain(`N:;Bo;;;${CRLF}`);
    expect(vcf).toContain("CATEGORIES:personal");
  });

  it("escapes commas, semicolons, backslashes and line breaks", () => {
    const vcf = contactToVCard({
      name: "Doe, Jane; Jr \\ Co",
      email: "a;b@example.com",
      phone: "1,2",
      type: "personal",
    });
    expect(vcf).toContain(`FN:Doe\\, Jane\\; Jr \\\\ Co${CRLF}`);
    expect(vcf).toContain(`EMAIL:a\\;b@example.com${CRLF}`);
    expect(vcf).toContain(`TEL:1\\,2${CRLF}`);
    expect(escapeVCardValue("a\nb")).toBe("a\\nb");
    expect(escapeVCardValue("a\r\nb")).toBe("a\\nb");
  });

  it("puts the last word into the family name and the rest into the given name", () => {
    expect(splitVCardName("  Mary  Jane  Watson ")).toEqual({ family: "Watson", given: "Mary Jane" });
    expect(splitVCardName("Cher")).toEqual({ family: "", given: "Cher" });
  });
});

describe("vCardFileName (CK-22)", () => {
  it("slugifies the name", () => {
    expect(vCardFileName("Ada Quill")).toBe("ada-quill.vcf");
    expect(vCardFileName("Jürgen Müller")).toBe("jurgen-muller.vcf");
    expect(vCardFileName("Doe, Jane")).toBe("doe-jane.vcf");
  });

  it("falls back to contact.vcf when nothing usable is left", () => {
    expect(vCardFileName("***")).toBe("contact.vcf");
  });
});
