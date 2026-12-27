import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { parseContactsJson, type ParsedImportFile } from "../lib/importContacts";
import type { Contact } from "../lib/types";
import { ImportContactsButton } from "./ImportContactsButton";

beforeEach(() => {
  vi.restoreAllMocks();
});

function parse(rows: unknown[]): ParsedImportFile {
  const result = parseContactsJson(JSON.stringify(rows));
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

describe("Import length limits (CK-26)", () => {
  it("accepts names of 100 and phones of 200 characters", () => {
    const name = "n".repeat(100);
    const phone = "1".repeat(200);
    expect(parse([{ name, phone }])).toEqual({
      valid: [{ name, phone, type: "personal" }],
      invalid: [],
    });
  });

  it("rejects a name of 101 characters", () => {
    expect(parse([{ name: "n".repeat(101) }])).toEqual({
      valid: [],
      invalid: [{ index: 0, reason: "Row 1: name must be at most 100 characters" }],
    });
  });

  it("rejects a phone of 201 characters", () => {
    expect(parse([{ name: "Ada" }, { name: "Grace", phone: "1".repeat(201) }])).toEqual({
      valid: [{ name: "Ada", type: "personal" }],
      invalid: [
        { index: 1, reason: "Row 2 (Grace): phone must be at most 200 characters" },
      ],
    });
  });

  it("measures length after trimming surrounding spaces", () => {
    const name = "n".repeat(100);
    const phone = "1".repeat(200);
    expect(parse([{ name: "   " + name + "  ", phone: "  " + phone + "   " }])).toEqual({
      valid: [{ name, phone, type: "personal" }],
      invalid: [],
    });
  });

  it("reports the name when both the name and the phone are too long", () => {
    expect(parse([{ name: "n".repeat(101), phone: "1".repeat(201) }]).invalid).toEqual([
      { index: 0, reason: "Row 1: name must be at most 100 characters" },
    ]);
  });

  it("shows overlong rows in the preview and imports only the valid rows", async () => {
    const user = userEvent.setup();
    const created: Contact = { _id: "c1", name: "Ada Lovelace", type: "personal" };
    const createSpy = vi.spyOn(api, "createContact").mockResolvedValue(created);
    const onImported = vi.fn();
    render(<ImportContactsButton onImported={onImported} loadExisting={async () => []} />);

    const payload = JSON.stringify([
      { name: "n".repeat(101) },
      { name: "Ada Lovelace" },
      { name: "Grace", phone: "1".repeat(201) },
    ]);
    fireEvent.change(screen.getByLabelText("Import contacts JSON"), {
      target: { files: [new File([payload], "contacts.json", { type: "application/json" })] },
    });

    const dialog = await screen.findByRole("dialog", { name: "Import contacts preview" });
    expect(dialog).toHaveTextContent("1 ready to import");
    expect(dialog).toHaveTextContent("2 invalid rows");
    expect(dialog).toHaveTextContent("Row 1: name must be at most 100 characters");
    expect(dialog).toHaveTextContent("Row 3 (Grace): phone must be at most 200 characters");
    expect(createSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Import 1 contact" }));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Imported 1 contact (2 skipped)."),
    );
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(createSpy).toHaveBeenCalledWith({ name: "Ada Lovelace", type: "personal" });
    expect(onImported).toHaveBeenCalledWith([created]);
  });
});
