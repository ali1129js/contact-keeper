/**
 * CK-17: keyboard shortcut catalog and the guard that keeps shortcuts from
 * firing while the user is typing. Pure: no React, no side effects.
 */

export type ShortcutAction = "help" | "filter" | "new";

export interface Shortcut {
  /** The KeyboardEvent.key that triggers the shortcut. */
  key: string;
  /** How the key is shown in the help dialog. */
  display: string;
  action: ShortcutAction;
  description: string;
}

export const SHORTCUTS: readonly Shortcut[] = [
  { key: "?", display: "?", action: "help", description: "Show this shortcuts help" },
  { key: "/", display: "/", action: "filter", description: "Focus the contact filter" },
  { key: "n", display: "n", action: "new", description: "Add a new contact" },
];

/** The small part of a keyboard event the resolver needs. */
export interface ShortcutKeyEvent {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
  defaultPrevented?: boolean;
}

/** The small part of an event target the typing guard needs. */
export interface ShortcutTarget {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
}

const TEXT_ENTRY_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/** True when keyboard focus is in a field where letters and symbols are typed. */
export function isTypingTarget(target: EventTarget | ShortcutTarget | null | undefined): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as ShortcutTarget;
  const tag = typeof el.tagName === "string" ? el.tagName.toUpperCase() : "";
  if (TEXT_ENTRY_TAGS.has(tag)) return true;
  if (el.isContentEditable) return true;
  const editable = el.getAttribute?.("contenteditable");
  return editable === "" || editable === "true" || editable === "plaintext-only";
}

/**
 * Returns the action for a key press, or null when the key is not a shortcut
 * or the press must be ignored (typing in a field, modifier held, IME
 * composition, or already handled).
 */
export function resolveShortcut(
  event: ShortcutKeyEvent,
  target?: EventTarget | ShortcutTarget | null,
): ShortcutAction | null {
  if (event.defaultPrevented || event.isComposing) return null;
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (isTypingTarget(target)) return null;
  const key = event.key === "N" ? "n" : event.key;
  return SHORTCUTS.find((s) => s.key === key)?.action ?? null;
}
