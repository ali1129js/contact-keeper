import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadJson } from "./downloadJson";

describe("downloadJson", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("starts a JSON file download with the given name and body", () => {
    const click = vi.fn();
    const revoke = vi.fn();
    vi.stubGlobal("URL", {
      createObjectURL: vi.fn(() => "blob:export"),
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

    downloadJson("contact-keeper-export.json", { version: 1, contacts: [] });

    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    const firstCall = vi.mocked(URL.createObjectURL).mock.calls[0];
    if (!firstCall) throw new Error("expected createObjectURL to be called");
    const blob = firstCall[0] as Blob;
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe("application/json");
    expect(created).toHaveLength(1);
    const link = created[0];
    if (!link) throw new Error("expected an anchor to be created");
    expect(link.download).toBe("contact-keeper-export.json");
    expect(link.href).toBe("blob:export");
    expect(click).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith("blob:export");
  });
});
