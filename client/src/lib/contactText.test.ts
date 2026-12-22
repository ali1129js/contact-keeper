import { describe, expect, it } from "vitest";
import { formatContactText } from "./contactText";

describe("formatContactText", () => {
  it("formats name, email, phone, and type as plain text", () => {
    expect(
      formatContactText({
        name: "Ada Quill",
        email: "ada@example.com",
        phone: "555-0101",
        type: "professional",
      })
    ).toBe("Name: Ada Quill\nEmail: ada@example.com\nPhone: 555-0101\nType: professional");
  });

  it("omits empty email and phone and trims whitespace", () => {
    expect(
      formatContactText({
        name: "  Linus  ",
        email: "   ",
        phone: undefined,
        type: "personal",
      })
    ).toBe("Name: Linus\nType: personal");
  });
});
