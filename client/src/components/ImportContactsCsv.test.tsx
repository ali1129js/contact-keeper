import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { formatContactsCsv } from "../lib/exportContactsCsv";
import { parseContactsJson, planContactImport } from "../lib/importContacts";
import { parseContactsCsv } from "../lib/importContactsCsv";
import headers from "../lib/csvHeaders.json";
import type { Contact } from "../lib/types";
import { ImportContactsButton } from "./ImportContactsButton";

beforeEach(() => {
  vi.restoreAllMocks();
});
afterEach(() => cleanup());

function data(raw: string) {
  const result = parseContactsCsv(raw);
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

function upload(raw: string | File, format: "csv" | "json" = "csv") {
  const file = typeof raw === "string" ? new File([raw], "contacts." + format) : raw;
  fireEvent.change(
    screen.getByLabelText(format === "csv" ? "Import contacts CSV" : "Import contacts JSON"),
    { target: { files: [file] } },
  );
}

describe("CK-30 CSV contact import", () => {
  it("reads comma-separated files and defaults empty optional cells like JSON", () => {
    const parsed = data(
      "name,email,phone,type\nAda Example,ada@example.com,12345,professional\nBlank Example,,,\n",
    );
    expect(parsed.invalid).toEqual([]);
    const json = parseContactsJson(
      JSON.stringify([
        { name: "Ada Example", email: "ada@example.com", phone: "12345", type: "professional" },
        { name: "Blank Example", email: "", phone: "", type: "" },
      ]),
    );
    if (!json.ok) throw new Error(json.error);
    expect(parsed.valid).toEqual(json.data.valid);
    expect(data("name\nOnly Name").valid).toEqual([{ name: "Only Name", type: "personal" }]);
  });

  it("reads German aliases, semicolon delimiters, a BOM and CRLF", () => {
    const bom = String.fromCharCode(0xfeff);
    const parsed = data(
      bom +
        "\r\n  NAME ; E-Mail ; TELEFON ; Typ \r\n" +
        "Mara Beispiel;mara@example.com;030 123;professional\r\n" +
        "Leo Beispiel;;;\r\n",
    );
    expect(parsed).toEqual({
      valid: [
        { name: "Mara Beispiel", email: "mara@example.com", phone: "030 123", type: "professional" },
        { name: "Leo Beispiel", type: "personal" },
      ],
      invalid: [],
    });
  });

  it("reads quoted delimiters, escaped quotes and line breaks", () => {
    const parsed = data(
      'name,email,phone\r\n"Doe, Jane ""JJ""",jane@example.com,"12\n34"\r\nNext Person,,\r\n',
    );
    expect(parsed.valid).toEqual([
      { name: 'Doe, Jane "JJ"', email: "jane@example.com", phone: "12\n34", type: "personal" },
      { name: "Next Person", type: "personal" },
    ]);
    expect(data('notes;name\n"a;b";"Semi; Colon"').valid).toEqual([
      { name: "Semi; Colon", type: "personal" },
    ]);
  });

  it.each([
    ["", /empty/i],
    ["email,phone\nada@example.com,123", /name/i],
    ["name,Name\nAda,Ada", /more than one/i],
    ["name,email,E-Mail\nAda,a@example.com,a@example.com", /more than one/i],
    ['name,phone\n"Ada,123\nBen,456', /unclosed quote/i],
    ['name,phone\n"Ada"x,123', /unexpected text/i],
  ])("rejects the whole file for malformed content %#", (raw, error) => {
    const result = parseContactsCsv(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(error);
  });

  it("lists invalid rows and keeps other rows and duplicate detection", () => {
    const parsed = data(
      [
        "name,email,phone,type",
        "Ada Example,ada@example.com,,",
        "Too Few,x@example.com",
        "Too Many,,, ,extra",
        "Bad Email,not-an-email,,",
        "",
        "Bad Type,,,unknown",
        "Ben Example,,555,",
      ].join("\n"),
    );
    expect(parsed.invalid.map((row) => row.index + 1)).toEqual([3, 4, 5, 7]);
    expect(parsed.invalid[0]?.reason).toContain("Row 3: expected 4 fields but found 2");
    const plan = planContactImport(parsed, [{ name: "Existing Ada", email: "ADA@example.com" }]);
    expect(plan.toImport).toEqual([{ name: "Ben Example", phone: "555", type: "personal" }]);
    expect(plan.duplicates).toHaveLength(1);
    expect(plan.invalid).toHaveLength(4);
  });

  it("round trips phones protected by the existing CSV export", () => {
    const phones = ["+49 30 123", "-123", "=123", "@123", "'Own apostrophe", "030 55"];
    const contacts = phones.map((phone, i) => ({
      name: "Person " + (i + 1),
      email: "",
      phone,
      type: "personal" as const,
      createdAt: "2027-01-01T00:00:00Z",
      updatedAt: "2027-01-01T00:00:00Z",
    }));
    const csv = formatContactsCsv(contacts);
    expect(csv).toContain("'+49 30 123");
    expect(data(csv).valid.map((contact) => contact.phone)).toEqual(phones);
  });

  it("rejects files over the size or row limit", () => {
    const rows = (n: number) =>
      "name\n" + Array.from({ length: n }, (_, i) => "Person " + (i + 1)).join("\n");
    expect(data(rows(500)).valid).toHaveLength(500);
    const tooMany = parseContactsCsv(rows(501));
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.error).toMatch(/too many rows/);

    const large = parseContactsCsv("name\n" + "a".repeat(headers.maxBytes));
    expect(large.ok).toBe(false);
    if (!large.ok) expect(large.error).toMatch(/too large/);
  });

  it("does not read an oversized CSV file", async () => {
    const loadExisting = vi.fn(async () => []);
    const create = vi.spyOn(api, "createContact");
    render(<ImportContactsButton onImported={vi.fn()} loadExisting={loadExisting} />);
    const file = new File(["name\nAda"], "large.csv", { type: "text/csv" });
    Object.defineProperty(file, "size", { value: headers.maxBytes + 1 });
    const readText = vi.fn(async () => "name\nAda");
    Object.defineProperty(file, "text", { value: readText });
    upload(file);
    expect(await screen.findByRole("alert")).toHaveTextContent(/too large/);
    expect(readText).not.toHaveBeenCalled();
    expect(loadExisting).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it("previews CSV, saves nothing on cancel and imports only new valid contacts after confirmation", async () => {
    const created: Contact = { _id: "new", name: "Ben Example", type: "personal" };
    const create = vi.spyOn(api, "createContact").mockResolvedValue(created);
    const onImported = vi.fn();
    render(
      <ImportContactsButton
        onImported={onImported}
        loadExisting={async () => [{ name: "Ada Example", email: "ada@example.com" }]}
      />,
    );
    expect(screen.getByRole("button", { name: "Import JSON" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Import CSV" })).toBeTruthy();
    const csv = "name,email\nAda Example,ada@example.com\nBen Example,\nBad,too,many\n";
    upload(csv);
    const dialog = await screen.findByRole("dialog", { name: "Import contacts preview" });
    expect(dialog).toHaveTextContent("1 ready to import");
    expect(dialog).toHaveTextContent("1 duplicate skipped");
    expect(dialog).toHaveTextContent("1 invalid row");
    expect(create).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(create).not.toHaveBeenCalled();

    upload(csv);
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Import 1 contact" }));
    await waitFor(() => expect(onImported).toHaveBeenCalledWith([created]));
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({ name: "Ben Example", type: "personal" });

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    upload(JSON.stringify([{ name: "JSON Person", type: "professional" }]), "json");
    expect(await screen.findByRole("dialog")).toHaveTextContent("JSON Person");
  });
});
