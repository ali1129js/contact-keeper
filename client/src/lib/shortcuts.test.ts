import { describe, expect, it } from "vitest";
import { SHORTCUTS, isTypingTarget, resolveShortcut } from "./shortcuts";

describe("CK-17 shortcuts catalog", () => {
  it("lists ?, / and n with unique keys and descriptions", () => {
    expect(SHORTCUTS.map((s) => [s.display, s.action])).toEqual([
      ["?", "help"],
      ["/", "filter"],
      ["n", "new"],
    ]);
    expect(new Set(SHORTCUTS.map((s) => s.key)).size).toBe(SHORTCUTS.length);
    for (const s of SHORTCUTS) expect(s.description.length).toBeGreaterThan(0);
  });
});

describe("CK-17 isTypingTarget", () => {
  it("treats inputs, textareas, selects and contenteditable as typing", () => {
    for (const tag of ["input", "TEXTAREA", "select"]) expect(isTypingTarget({ tagName: tag })).toBe(true);
    expect(isTypingTarget({ tagName: "DIV", isContentEditable: true })).toBe(true);
    expect(isTypingTarget({ tagName: "DIV", getAttribute: () => "true" })).toBe(true);
  });

  it("treats buttons, the body and missing targets as not typing", () => {
    expect(isTypingTarget({ tagName: "BUTTON" })).toBe(false);
    expect(isTypingTarget({ tagName: "DIV", getAttribute: () => null })).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
    expect(isTypingTarget(undefined)).toBe(false);
  });

  it("works with real DOM elements", () => {
    const input = document.createElement("input");
    const button = document.createElement("button");
    expect(isTypingTarget(input)).toBe(true);
    expect(isTypingTarget(button)).toBe(false);
  });
});

describe("CK-17 resolveShortcut", () => {
  const body = { tagName: "BODY" };

  it("maps ?, / and n (also N) to their actions", () => {
    expect(resolveShortcut({ key: "?" }, body)).toBe("help");
    expect(resolveShortcut({ key: "/" }, body)).toBe("filter");
    expect(resolveShortcut({ key: "n" }, body)).toBe("new");
    expect(resolveShortcut({ key: "N" }, body)).toBe("new");
  });

  it("returns null for other keys", () => {
    for (const key of ["a", "Escape", "Enter", " "]) expect(resolveShortcut({ key }, body)).toBeNull();
  });

  it("ignores shortcuts while typing in a field", () => {
    const input = { tagName: "INPUT" };
    expect(resolveShortcut({ key: "/" }, input)).toBeNull();
    expect(resolveShortcut({ key: "n" }, input)).toBeNull();
    expect(resolveShortcut({ key: "?" }, { tagName: "TEXTAREA" })).toBeNull();
  });

  it("ignores shortcuts with Ctrl, Meta or Alt, during composition, or when handled", () => {
    expect(resolveShortcut({ key: "n", ctrlKey: true }, body)).toBeNull();
    expect(resolveShortcut({ key: "/", metaKey: true }, body)).toBeNull();
    expect(resolveShortcut({ key: "?", altKey: true }, body)).toBeNull();
    expect(resolveShortcut({ key: "n", isComposing: true }, body)).toBeNull();
    expect(resolveShortcut({ key: "n", defaultPrevented: true }, body)).toBeNull();
  });
});
