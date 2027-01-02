import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { contactToVCard } from "../lib/contactVCard";
import { planContactImport } from "../lib/importContacts";
import { parseContactsVCard } from "../lib/importContactsVCard";
import limits from "../lib/vcardLimits.json";
import type { Contact } from "../lib/types";
import { ImportContactsButton } from "./ImportContactsButton";

beforeEach(() => {
  vi.restoreAllMocks();
});
afterEach(() => cleanup());

const B = String.fromCharCode(92);

function card(fields: string[], version = "3.0", newline = "\n") {
  return ["BEGIN:VCARD", "VERSION:" + version, ...fields, "END:VCARD", ""].join(newline);
}

function data(raw: string) {
  const result = parseContactsVCard(raw);
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

function upload(raw: string | File) {
  const file = typeof raw === "string" ? new File([raw], "contacts.vcf", { type: "text/vcard" }) : raw;
  fireEvent.change(screen.getByLabelText("Import contacts vCard"), {
    target: { files: [file] },
  });
}

describe("CK-31 vCard contact import", () => {
  it("reads a single vCard 3.0 contact", () => {
    expect(
      data(card(["FN:Ada Example", "EMAIL:ada@example.com", "TEL:+49 30 123"])).valid,
    ).toEqual([
      { name: "Ada Example", email: "ada@example.com", phone: "+49 30 123", type: "personal" },
    ]);
  });

  it("reads multiple contacts of both versions with a BOM and CRLF", () => {
    const raw =
      String.fromCharCode(0xfeff) +
      card(
        [
          "FN:Ada Example",
          "N:Other;Name;;;",
          "item1.EMAIL;TYPE=INTERNET,WORK:ada@example.com",
          "item2.TEL;TYPE=CELL:123",
          "CATEGORIES:Friends,Professional",
        ],
        "3.0",
        "\r\n",
      ) +
      "\r\n" +
      card(
        [
          "fn:Ben Example",
          'email;type="work:office":ben@example.com',
          "item1.TEL;VALUE=uri:tel:+4930123",
          "categories:Unknown",
        ],
        "4.0",
        "\r\n",
      );
    const parsed = data(raw);
    expect(parsed.invalid).toEqual([]);
    expect(parsed.valid).toEqual([
      { name: "Ada Example", email: "ada@example.com", phone: "123", type: "professional" },
      { name: "Ben Example", email: "ben@example.com", phone: "+4930123", type: "personal" },
    ]);
  });

  it.each(["\n", "\r\n"])("unfolds lines with ending %j", (newline) => {
    const parsed = data(
      card(
        ["FN:Ada Ex" + newline + " ample", "EMAIL:ada@" + newline + "\texample.com", "FNX:ignored"],
        "4.0",
        newline,
      ),
    );
    expect(parsed.valid).toEqual([
      { name: "Ada Example", email: "ada@example.com", type: "personal" },
    ]);
    expect(data(card(["FN:Ada" + newline + "  Example"], "3.0", newline)).valid[0]?.name).toBe(
      "Ada Example",
    );
  });

  it("unescapes commas, semicolons, backslashes and line breaks", () => {
    const fn = ["Ada" + B + ", the first", "X" + B + "; Y", B + B, "Line"].join(" ");
    const parsed = data(
      card([
        "FN:" + fn + B + "nNext" + B + "NLast",
        "CATEGORIES:friends" + B + ",professional",
      ]),
    );
    expect(parsed.valid).toEqual([
      {
        name: "Ada, the first X; Y " + B + " Line\nNext\nLast",
        type: "personal",
      },
    ]);
    expect(data(card(["FN:Literal " + B + B + "n"])).valid[0]?.name).toBe("Literal " + B + "n");
  });

  it("falls back to the structured name when FN is missing", () => {
    expect(
      data(
        card(["N:Example;Ada;Maria;Dr.;Jr."]) +
          card(["N:Doe" + B + ", Smith;Ben;;;"], "4.0"),
      ).valid,
    ).toEqual([
      { name: "Dr. Ada Maria Example Jr.", type: "personal" },
      { name: "Ben Doe, Smith", type: "personal" },
    ]);
  });

  it("lists unsupported versions and invalid contacts by contact number", () => {
    const parsed = data(
      card(["FN:Old Person"], "2.1") +
        card(["EMAIL:missing@example.com"]) +
        card(["FN:Bad Email", "EMAIL:bad"]) +
        card(["FN:Future"], "5.0") +
        card(["FN:Valid Person"], "4.0") +
        "BEGIN:VCARD\nFN:No Version\nEND:VCARD\n",
    );
    expect(parsed.valid).toEqual([{ name: "Valid Person", type: "personal" }]);
    expect(parsed.invalid.map((r) => r.index)).toEqual([0, 1, 2, 3, 5]);
    expect(parsed.invalid[0]?.reason).toContain("Contact 1: unsupported vCard version (2.1)");
    expect(parsed.invalid[1]?.reason).toContain("Contact 2: name is required");
    expect(parsed.invalid[3]?.reason).toContain("Contact 4: unsupported vCard version (5.0)");
  });

  it.each([
    ["", /no contacts/i],
    ["not a vcard", /invalid vcard/i],
    ["BEGIN:VCARD\nVERSION:3.0\nFN:Ada", /missing END:VCARD/],
    [card(["FN:Ada"]) + "BEGIN:VCARD\nVERSION:4.0\nFN:Ben\n", /Contact 2: missing END:VCARD/],
    ["BEGIN:VCARD\nVERSION:3.0\n" + card(["FN:Ada"]), /missing END:VCARD/],
    ["END:VCARD", /unexpected END:VCARD/i],
  ])("rejects the whole malformed file %#", (raw, error) => {
    const result = parseContactsVCard(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(error);
  });

  it("rejects files over the size or contact limit", async () => {
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) => card(["FN:Person " + String(i + 1)])).join("");
    expect(data(many(limits.maxContacts)).valid).toHaveLength(500);
    const tooMany = parseContactsVCard(many(501));
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.error).toMatch(/too many contacts/);

    const base = card(["FN:Ada", "NOTE:"]);
    const large =
      "BEGIN:VCARD\nVERSION:3.0\nFN:Ada\nNOTE:" +
      "ä".repeat(limits.maxBytes / 2) +
      "\nEND:VCARD";
    const oversized = parseContactsVCard(large);
    expect(oversized.ok).toBe(false);
    if (!oversized.ok) expect(oversized.error).toMatch(/too large/);

    const loadExisting = vi.fn(async () => []);
    const create = vi.spyOn(api, "createContact");
    render(<ImportContactsButton onImported={vi.fn()} loadExisting={loadExisting} />);
    const file = new File([base], "large.vcf");
    Object.defineProperty(file, "size", { value: limits.maxBytes + 1 });
    const readText = vi.fn(async () => base);
    Object.defineProperty(file, "text", { value: readText });
    upload(file);
    expect(await screen.findByRole("alert")).toHaveTextContent(/too large/);
    expect(readText).not.toHaveBeenCalled();
    expect(loadExisting).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it("round trips contacts from the existing vCard download", () => {
    const contacts = [
      {
        name: "Ada, " + "Long; Name " + B + " Test",
        email: "ada@example.com",
        phone: "+49 30 123",
        type: "professional" as const,
      },
      { name: "Mara", type: "personal" as const },
      { name: "Two\nLines", phone: "123", type: "personal" as const },
    ];
    expect(data(contacts.map(contactToVCard).join("")).valid).toEqual(contacts);
  });

  it("skips duplicates of existing contacts and within the file", () => {
    const parsed = data(
      card(["FN:Changed Ada", "EMAIL:ADA@example.com"]) +
        card(["FN:Ben", "TEL:123"]) +
        card(["FN:ben", "TEL:123"], "4.0") +
        card(["FN:Existing Name"]),
    );
    const existing = [
      { name: "Ada", email: "ada@example.com" },
      { name: "Existing Name" },
    ];
    const plan = planContactImport(parsed, existing);
    expect(plan.toImport).toEqual([{ name: "Ben", phone: "123", type: "personal" }]);
    expect(plan.duplicates).toHaveLength(3);
  });

  it("shows extra values, cancels without saving and imports only new contacts", async () => {
    const created: Contact = { _id: "new", name: "Ben", type: "personal" };
    const create = vi.spyOn(api, "createContact").mockResolvedValue(created);
    const onImported = vi.fn();
    render(
      <ImportContactsButton
        onImported={onImported}
        loadExisting={async () => [{ name: "Ada", email: "ada@example.com" }]}
      />,
    );
    expect(screen.getByRole("button", { name: "Import JSON" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Import CSV" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Import vCard" })).toBeTruthy();
    const raw =
      card(["FN:Ada", "EMAIL:ada@example.com"]) +
      card(
        [
          "FN:Ben",
          "EMAIL:ben@example.com",
          "EMAIL:other@example.com",
          "TEL:111",
          "TEL:222",
        ],
        "4.0",
      ) +
      card(["FN:Old 1"], "2.1") +
      card(["FN:Old 2"], "2.1") +
      card(["FN:Old 3"], "2.1") +
      card(["FN:Old 4"], "2.1") +
      card(["FN:Cara", "TEL:333", "TEL:444"]);

    upload(raw);
    const dialog = await screen.findByRole("dialog", { name: "Import contacts preview" });
    expect(dialog).toHaveTextContent("2 ready to import");
    expect(dialog).toHaveTextContent("1 duplicate skipped");
    expect(dialog).toHaveTextContent("Contact 2 (Ben): multiple email addresses and phone numbers");
    expect(dialog).toHaveTextContent("Contact 7 (Cara): multiple phone numbers");
    expect(dialog).toHaveTextContent("Contact 6: unsupported vCard version");
    expect(create).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(create).not.toHaveBeenCalled();
    expect(onImported).not.toHaveBeenCalled();

    upload(raw);
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Import 2 contacts" }));
    await waitFor(() => expect(onImported).toHaveBeenCalledTimes(1));
    expect(create).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenNthCalledWith(1, {
      name: "Ben",
      email: "ben@example.com",
      phone: "111",
      type: "personal",
    });
    expect(create).toHaveBeenNthCalledWith(2, { name: "Cara", phone: "333", type: "personal" });

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    upload("BEGIN:VCARD\nVERSION:3.0\nFN:Broken");
    expect(await screen.findByRole("alert")).toHaveTextContent(/missing END:VCARD/);
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.change(screen.getByLabelText("Import contacts CSV"), {
      target: { files: [new File(["name\nCSV Person"], "contacts.csv")] },
    });
    const csvDialog = await screen.findByRole("dialog");
    expect(csvDialog).toHaveTextContent("CSV Person");
    expect(csvDialog).not.toHaveTextContent("Extra contact details");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    fireEvent.change(screen.getByLabelText("Import contacts JSON"), {
      target: { files: [new File([JSON.stringify([{ name: "JSON Person" }])], "contacts.json")] },
    });
    expect(await screen.findByRole("dialog")).toHaveTextContent("JSON Person");
  });
});
