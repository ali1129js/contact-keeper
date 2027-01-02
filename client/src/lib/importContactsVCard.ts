import type { ContactInput } from "./types";
import limits from "./vcardLimits.json";
import {
  validateRow,
  type InvalidRow,
  type ImportWarning,
  type ParseContactsResult,
} from "./importContacts";

const BACKSLASH = String.fromCharCode(92);

interface Property {
  name: string;
  value: string;
}

function splitUnescaped(value: string, delimiter: string): string[] {
  const parts: string[] = [];
  let part = "";
  for (let i = 0; i < value.length; i += 1) {
    const c = value.charAt(i);
    if (c === BACKSLASH && i + 1 < value.length) {
      part += c + value.charAt(i + 1);
      i += 1;
    } else if (c === delimiter) {
      parts.push(part);
      part = "";
    } else {
      part += c;
    }
  }
  parts.push(part);
  return parts;
}

function unescapeText(value: string): string {
  return value.replace(/\\([\\,;nN])/g, (_match, c: string) =>
    c === "n" || c === "N" ? "\n" : c,
  );
}

function parseProperty(line: string): Property | null {
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line.charAt(i);
    if (c === '"') quoted = !quoted;
    if (c === ":" && !quoted) {
      const descriptor = line.slice(0, i).split(";")[0] ?? "";
      const name = descriptor.slice(descriptor.lastIndexOf(".") + 1).trim().toUpperCase();
      return name ? { name, value: line.slice(i + 1) } : null;
    }
  }
  return null;
}

function structuredName(value: string): string {
  const parts = splitUnescaped(value, ";").map((part) =>
    splitUnescaped(part, ",")
      .map((piece) => unescapeText(piece).trim())
      .filter(Boolean)
      .join(" "),
  );
  // N stores family, given, additional, prefixes, suffixes.
  return [3, 1, 2, 0, 4]
    .map((i) => parts[i] ?? "")
    .filter(Boolean)
    .join(" ");
}

export function parseContactsVCard(raw: string): ParseContactsResult {
  if (new TextEncoder().encode(raw).length > limits.maxBytes) {
    return { ok: false, error: "The vCard file is too large. Choose a file of 2 MB or less." };
  }
  const text = (raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw).replace(
    /\r?\n[ \t]/g,
    "",
  );
  const lines = text.split(/\r?\n/);
  const cards: string[][] = [];
  let current: string[] | null = null;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const marker = line.trim().toUpperCase();
    if (marker === "BEGIN:VCARD") {
      if (current) {
        return {
          ok: false,
          error: "Contact " + String(cards.length + 1) + ": missing END:VCARD.",
        };
      }
      if (cards.length >= limits.maxContacts) {
        return {
          ok: false,
          error:
            "The vCard file has too many contacts. Import at most " +
            String(limits.maxContacts) +
            " contacts at a time.",
        };
      }
      current = [];
    } else if (marker === "END:VCARD") {
      if (!current) {
        return { ok: false, error: "Unexpected END:VCARD without BEGIN:VCARD." };
      }
      cards.push(current);
      current = null;
    } else if (current) {
      if (line !== "") current.push(line);
    } else if (line.trim() !== "") {
      return {
        ok: false,
        error: "Invalid vCard file: unexpected content outside a contact.",
      };
    }
  }

  if (current) {
    return {
      ok: false,
      error: "Contact " + String(cards.length + 1) + ": missing END:VCARD.",
    };
  }
  if (cards.length === 0) {
    return { ok: false, error: "The vCard file contains no contacts." };
  }

  const valid: ContactInput[] = [];
  const invalid: InvalidRow[] = [];
  const warnings: ImportWarning[] = [];

  cards.forEach((card, index) => {
    const label = "Contact " + String(index + 1);
    const properties: Property[] = [];
    for (const line of card) {
      const property = parseProperty(line);
      if (property) properties.push(property);
    }
    // Read the version independently so unsupported legacy cards are reported as such.
    const versionLine = card.find((line) => /^version\s*:/i.test(line));
    const version = versionLine ? versionLine.slice(versionLine.indexOf(":") + 1).trim() : "";
    if (!limits.supportedVersions.includes(version)) {
      invalid.push({
        index,
        reason:
          label +
          ": unsupported vCard version" +
          (version ? " (" + version + ")" : " (missing VERSION)") +
          ". Supported versions are 3.0 and 4.0",
      });
      return;
    }
    if (card.some((line) => parseProperty(line) === null)) {
      invalid.push({ index, reason: label + ": contains a malformed vCard line" });
      return;
    }

    const values = (name: string) =>
      properties.filter((p) => p.name === name).map((p) => p.value);
    const fn = values("FN")[0];
    const name =
      fn !== undefined && unescapeText(fn).trim()
        ? unescapeText(fn)
        : structuredName(values("N")[0] ?? "");
    const emails = values("EMAIL");
    const phones = values("TEL");
    const categories = values("CATEGORIES")
      .flatMap((value) => splitUnescaped(value, ","))
      .map((value) => unescapeText(value).trim().toLowerCase());
    const type =
      categories.find((value) => value === "personal" || value === "professional") ?? "personal";

    let phone = phones[0] === undefined ? undefined : unescapeText(phones[0]).trim();
    if (version === "4.0" && phone !== undefined && /^tel:/i.test(phone)) {
      phone = phone.slice(4);
    }

    const result = validateRow(
      {
        name,
        email: emails[0] === undefined ? undefined : unescapeText(emails[0]),
        phone,
        type,
      },
      index,
    );
    if (result.ok) valid.push(result.contact);
    else {
      invalid.push({
        index,
        reason: result.reason.replace("Row " + String(index + 1), label),
      });
    }

    const extras: string[] = [];
    if (emails.length > 1) extras.push("email addresses");
    if (phones.length > 1) extras.push("phone numbers");
    if (extras.length > 0) {
      warnings.push({
        index,
        reason:
          label +
          (name.trim() ? " (" + name.trim() + ")" : "") +
          ": multiple " +
          extras.join(" and ") +
          "; only the first value of each is used.",
      });
    }
  });

  return { ok: true, data: { valid, invalid, warnings, format: "vcard" } };
}
