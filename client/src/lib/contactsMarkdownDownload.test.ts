import { afterEach, describe, expect, it, vi } from "vitest";
import { VISIBLE_MARKDOWN_FILENAME, downloadContactsMarkdown, formatContactsMarkdown } from "./contactsMarkdown";

describe("downloadContactsMarkdown (CK-19)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("saves the Markdown table as contact-keeper-visible.md", async () => {
    const click = vi.fn();
    const revoke = vi.fn();
    vi.stubGlobal("URL", {
      createObjectURL: vi.fn(() => "blob:markdown"),
      revokeObjectURL: revoke,
    });
    const create = document.createElement.bind(document);
    const created: HTMLAnchorElement[] = [];
    vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      const el = create(tag);
      if (tag === "a") {
        el.click = click;
        created.push(el as HTMLAnchorElement);
      }
      return el;
    });

    const contacts = [{ name: "Ada Lovelace", email: "ada@example.com", phone: "555-0100", type: "professional" as const }];
    downloadContactsMarkdown(contacts);

    expect(VISIBLE_MARKDOWN_FILENAME).toBe("contact-keeper-visible.md");
    const firstCall = vi.mocked(URL.createObjectURL).mock.calls[0];
    if (!firstCall) throw new Error("expected createObjectURL to be called");
    const blob = firstCall[0] as Blob;
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe("text/markdown;charset=utf-8");
    expect(await blob.text()).toBe(`${formatContactsMarkdown(contacts)}\n`);
    expect(created).toHaveLength(1);
    const link = created[0];
    if (!link) throw new Error("expected an anchor to be created");
    expect(link.download).toBe("contact-keeper-visible.md");
    expect(link.href).toBe("blob:markdown");
    expect(click).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith("blob:markdown");
  });
});
