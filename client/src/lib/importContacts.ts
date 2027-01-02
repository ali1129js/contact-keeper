import type { ContactInput, ContactType } from "./types";

export const SUPPORTED_EXPORT_VERSION = 1 as const;

export interface ExistingContactLike {
  name: string;
  email?: string;
  phone?: string;
}

export interface InvalidRow {
  index: number;
  reason: string;
}

export interface DuplicateRow {
  name: string;
  reason: string;
}

export interface ImportWarning {
  index: number;
  reason: string;
}

export interface ParsedImportFile {
  warnings?: ImportWarning[];
  format?: "vcard";
  valid: ContactInput[];
  invalid: InvalidRow[];
}

export type ParseContactsResult =
  | { ok: true; data: ParsedImportFile }
  | { ok: false; error: string };

export interface ImportPlan {
  warnings?: ImportWarning[];
  format?: "vcard";
  toImport: ContactInput[];
  duplicates: DuplicateRow[];
  invalid: InvalidRow[];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(email?: string): string | null {
  if (!email) return null;
  const trimmed = email.trim().toLowerCase();
  return trimmed ? trimmed : null;
}

function normalizeNamePhone(name: string, phone?: string): string | null {
  const cleanName = name.trim().toLowerCase();
  const cleanPhone = (phone ?? "").replace(/\s+/g, "").toLowerCase();
  if (!cleanName || !cleanPhone) return null;
  return `${cleanName}|${cleanPhone}`;
}

function normalizeNameOnly(name: string, email?: string, phone?: string): string | null {
  if (normalizeEmail(email) || (phone ?? "").trim()) return null;
  const cleanName = name.trim().toLowerCase();
  return cleanName ? cleanName : null;
}

export function validateRow(raw: unknown, index: number): { ok: true; contact: ContactInput } | { ok: false; reason: string } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, reason: `Row ${index + 1}: must be an object` };
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.name !== "string" || !obj.name.trim()) {
    return { ok: false, reason: `Row ${index + 1}: name is required` };
  }
  const name = obj.name.trim();
  // CK-26: match the server limits so the preview rejects rows the server would refuse.
  if (name.length > 100) {
    return { ok: false, reason: "Row " + String(index + 1) + ": name must be at most 100 characters" };
  }

  let email: string | undefined;
  if (obj.email !== undefined && obj.email !== null && obj.email !== "") {
    if (typeof obj.email !== "string") {
      return { ok: false, reason: `Row ${index + 1} (${name}): email must be a string` };
    }
    const trimmed = obj.email.trim();
    if (trimmed) {
      if (!EMAIL_RE.test(trimmed)) {
        return { ok: false, reason: `Row ${index + 1} (${name}): invalid email address` };
      }
      email = trimmed;
    }
  }

  let phone: string | undefined;
  if (obj.phone !== undefined && obj.phone !== null && obj.phone !== "") {
    if (typeof obj.phone !== "string") {
      return { ok: false, reason: `Row ${index + 1} (${name}): phone must be a string` };
    }
    const trimmed = obj.phone.trim();
    if (trimmed.length > 200) {
      return {
        ok: false,
        reason:
          "Row " + String(index + 1) + " (" + name + "): phone must be at most 200 characters",
      };
    }
    if (trimmed) phone = trimmed;
  }

  let type: ContactType = "personal";
  if (obj.type !== undefined && obj.type !== null && obj.type !== "") {
    if (obj.type !== "personal" && obj.type !== "professional") {
      return { ok: false, reason: `Row ${index + 1} (${name}): type must be personal or professional` };
    }
    type = obj.type;
  }

  const contact: ContactInput = { name, type };
  if (email !== undefined) contact.email = email;
  if (phone !== undefined) contact.phone = phone;
  return { ok: true, contact };
}

export function parseContactsJson(raw: string): ParseContactsResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "File is not valid JSON." };
  }

  let rows: unknown[];
  if (Array.isArray(parsed)) {
    rows = parsed;
  } else if (typeof parsed === "object" && parsed !== null) {
    const record = parsed as Record<string, unknown>;
    if (typeof record.version === "number" && record.version > SUPPORTED_EXPORT_VERSION) {
      return {
        ok: false,
        error: `Unsupported export version (${record.version}).`,
      };
    }
    if (!Array.isArray(record.contacts)) {
      return {
        ok: false,
        error: 'Expected a JSON array or an export object with a "contacts" array.',
      };
    }
    rows = record.contacts;
  } else {
    return { ok: false, error: "Backup root must be a JSON object or array." };
  }

  const valid: ContactInput[] = [];
  const invalid: InvalidRow[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const res = validateRow(rows[i], i);
    if (res.ok) valid.push(res.contact);
    else invalid.push({ index: i, reason: res.reason });
  }

  return { ok: true, data: { valid, invalid } };
}

export function planContactImport(
  parsed: ParsedImportFile,
  existing: readonly ExistingContactLike[],
): ImportPlan {
  const seenEmails = new Set<string>();
  const seenNamePhones = new Set<string>();
  const seenNameOnly = new Set<string>();

  for (const item of existing) {
    const em = normalizeEmail(item.email);
    if (em) seenEmails.add(em);
    const np = normalizeNamePhone(item.name, item.phone);
    if (np) seenNamePhones.add(np);
    const no = normalizeNameOnly(item.name, item.email, item.phone);
    if (no) seenNameOnly.add(no);
  }

  const toImport: ContactInput[] = [];
  const duplicates: DuplicateRow[] = [];

  for (const candidate of parsed.valid) {
    const em = normalizeEmail(candidate.email);
    const np = normalizeNamePhone(candidate.name, candidate.phone);
    const no = normalizeNameOnly(candidate.name, candidate.email, candidate.phone);

    if (em && seenEmails.has(em)) {
      duplicates.push({ name: candidate.name, reason: `duplicate email (${candidate.email})` });
      continue;
    }
    if (np && seenNamePhones.has(np)) {
      duplicates.push({ name: candidate.name, reason: "duplicate name and phone" });
      continue;
    }
    if (no && seenNameOnly.has(no)) {
      duplicates.push({ name: candidate.name, reason: "duplicate name" });
      continue;
    }

    if (em) seenEmails.add(em);
    if (np) seenNamePhones.add(np);
    if (no) seenNameOnly.add(no);
    toImport.push(candidate);
  }

  return {
    toImport,
    duplicates,
    invalid: parsed.invalid,
    ...(parsed.warnings ? { warnings: parsed.warnings } : {}),
    ...(parsed.format ? { format: parsed.format } : {}),
  };
}

export function readFileText(file: File): Promise<string> {
  if (typeof file.text === "function") return file.text();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error ?? new Error("Could not read file"));
    reader.readAsText(file);
  });
}
