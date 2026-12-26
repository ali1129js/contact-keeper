import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Contact } from "../lib/types";
import { ContactItem } from "./ContactItem";

const contact: Contact = {
  _id: "1",
  name: "Ada Quill",
  email: "ada@example.com",
  phone: "555-0101",
  type: "professional",
};

function captureDownload() {
  const parts: string[] = [];
  const types: (string | undefined)[] = [];
  const OriginalBlob = globalThis.Blob;
  class CapturingBlob extends OriginalBlob {
    constructor(p?: BlobPart[], options?: BlobPropertyBag) {
      super(p, options);
      if (p) parts.push(...p.map(String));
      types.push(options?.type);
    }
  }
  vi.stubGlobal("Blob", CapturingBlob);
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:vcard");
  const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const names: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    names.push(this.download);
  });
  return { parts, types, names, revoke };
}

describe("ContactItem vCard button (CK-22)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("sits after Copy and saves {name-slug}.vcf, announcing it politely", async () => {
    const { parts, types, names, revoke } = captureDownload();
    const user = userEvent.setup();
    render(<ContactItem contact={contact} onEdit={vi.fn()} onDelete={vi.fn()} onDuplicate={vi.fn()} />);
    const copy = screen.getByRole("button", { name: "Copy contact Ada Quill" });
    const btn = screen.getByRole("button", { name: "Download Ada Quill as vCard" });
    expect(btn).toHaveTextContent("vCard");
    expect(copy.nextElementSibling).toBe(btn);

    await user.click(btn);
    expect(names).toEqual(["ada-quill.vcf"]);
    expect(types).toEqual(["text/vcard;charset=utf-8"]);
    expect(parts.join("")).toContain("BEGIN:VCARD\r\nVERSION:3.0\r\n");
    expect(parts.join("")).toContain("FN:Ada Quill\r\n");
    expect(revoke).toHaveBeenCalledWith("blob:vcard");
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Downloaded Ada Quill as vCard");
    expect(status).toHaveAttribute("aria-live", "polite");
  });

  it("keeps the single status region and the Copy announcement", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<ContactItem contact={contact} onEdit={vi.fn()} onDelete={vi.fn()} onDuplicate={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Copy contact Ada Quill" }));
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent("Copied");
  });
});
