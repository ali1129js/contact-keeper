import type { ContactInput } from "./types";
import headers from "./csvHeaders.json";
import {
  validateRow,
  type InvalidRow,
  type ParseContactsResult,
} from "./importContacts";

type Field = "name" | "email" | "phone" | "type";
type Delimiter = "," | ";";

interface RecordRow {
  line: number;
  fields: string[];
}

const FIELDS: Field[] = ["name", "email", "phone", "type"];
const QUOTE = '"';
const LF = String.fromCharCode(10);
const CR = String.fromCharCode(13);

function isNewline(c: string): boolean {
  return c === LF || c === CR;
}

function delimiterOf(text: string): Delimiter {
  let start = 0;
  // Find the first line that is not blank.
  while (start < text.length) {
    let end = start;
    while (end < text.length && !isNewline(text.charAt(end))) end++;
    if (text.slice(start, end).trim() !== "") break;
    start = end + 1;
  }
  let commas = 0;
  let semicolons = 0;
  let quoted = false;
  for (let i = start; i < text.length; i++) {
    const c = text.charAt(i);
    if (c === QUOTE) {
      if (quoted && text.charAt(i + 1) === QUOTE) i++;
      else quoted = !quoted;
    } else if (!quoted) {
      if (isNewline(c)) break;
      if (c === ",") commas++;
      if (c === ";") semicolons++;
    }
  }
  return semicolons > commas ? ";" : ",";
}

function readRecords(
  text: string,
  delimiter: Delimiter,
): { ok: true; rows: RecordRow[] } | { ok: false; error: string } {
  const rows: RecordRow[] = [];
  let fields: string[] = [];
  let field = "";
  let inQuotes = false;
  let wasQuoted = false;
  let closedQuote = false;
  let active = false;
  let line = 1;
  let recordLine = 1;

  function endField() {
    fields.push(field);
    field = "";
    wasQuoted = false;
    closedQuote = false;
  }

  function endRecord() {
    endField();
    if (active) rows.push({ line: recordLine, fields });
    fields = [];
    active = false;
  }

  for (let i = 0; i < text.length; i++) {
    const c = text.charAt(i);
    if (inQuotes) {
      if (c === QUOTE) {
        if (text.charAt(i + 1) === QUOTE) {
          field += QUOTE;
          i++;
        } else {
          inQuotes = false;
          closedQuote = true;
        }
      } else {
        field += c;
        if (c === CR) {
          if (text.charAt(i + 1) !== LF) line++;
        } else if (c === LF) {
          line++;
        }
      }
      continue;
    }

    if (isNewline(c)) {
      if (c === CR && text.charAt(i + 1) === LF) i++;
      endRecord();
      line++;
      recordLine = line;
      if (rows.length > headers.maxRows + 1) {
        return {
          ok: false,
          error: "The CSV file has too many rows. Import at most " + headers.maxRows + " contacts at a time.",
        };
      }
      continue;
    }

    if (c === delimiter) {
      active = true;
      endField();
      continue;
    }

    if (closedQuote) {
      if (c === " " || c === "\t") continue;
      return {
        ok: false,
        error: "CSV row " + line + ": unexpected text after a closing quote.",
      };
    }

    if (c === QUOTE) {
      if (field.trim() !== "") {
        return {
          ok: false,
          error: "CSV row " + line + ": unexpected quote inside an unquoted field.",
        };
      }
      field = "";
      inQuotes = true;
      wasQuoted = true;
      active = true;
      continue;
    }

    if (!wasQuoted) field += c;
    if (c.trim() !== "") active = true;
  }

  if (inQuotes) {
    return {
      ok: false,
      error: "CSV row " + recordLine + ": unclosed quote. Close the quoted field and try again.",
    };
  }
  endRecord();
  return { ok: true, rows };
}

export function parseContactsCsv(raw: string): ParseContactsResult {
  if (new TextEncoder().encode(raw).length > headers.maxBytes) {
    return { ok: false, error: "The CSV file is too large. Choose a file of 2 MB or less." };
  }
  const text = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
  const records = readRecords(text, delimiterOf(text));
  if (!records.ok) return records;
  const [header, ...data] = records.rows;
  if (!header) {
    return { ok: false, error: "The CSV file is empty. Add a header row with a name column." };
  }
  if (data.length > headers.maxRows) {
    return {
      ok: false,
      error: "The CSV file has too many rows. Import at most " + headers.maxRows + " contacts at a time.",
    };
  }

  const normalized = header.fields.map((value) => value.trim().toLowerCase());
  const columns: (Field | null)[] = [];
  const seen = new Set<Field>();
  for (const value of normalized) {
    const field = FIELDS.find((candidate) => headers.aliases[candidate].includes(value)) ?? null;
    if (field) {
      if (seen.has(field)) {
        return {
          ok: false,
          error: 'More than one CSV column maps to "' + field + '". Keep only one column for each field.',
        };
      }
      seen.add(field);
    }
    columns.push(field);
  }
  if (!seen.has("name")) {
    return {
      ok: false,
      error: 'The CSV file needs a "name" column. The first non-empty row must contain column headers.',
    };
  }

  const exportedByContactKeeper =
    normalized.join(",") === "name,email,phone,type,createdat,updatedat";
  const valid: ContactInput[] = [];
  const invalid: InvalidRow[] = [];

  for (const row of data) {
    const index = row.line - 1;
    if (row.fields.length !== columns.length) {
      invalid.push({
        index,
        reason:
          "Row " +
          row.line +
          ": expected " +
          columns.length +
          " fields but found " +
          row.fields.length,
      });
      continue;
    }
    const contact: Partial<Record<Field, string>> = {};
    columns.forEach((field, column) => {
      if (!field) return;
      let value = row.fields[column] ?? "";
      if (
        field === "phone" &&
        exportedByContactKeeper &&
        value.charAt(0) === "'" &&
        value.length > 1 &&
        headers.protectedPhonePrefixes.includes(value.charAt(1))
      ) {
        value = value.slice(1);
      }
      contact[field] = value;
    });
    const result = validateRow(contact, index);
    if (result.ok) valid.push(result.contact);
    else invalid.push({ index, reason: result.reason });
  }
  return { ok: true, data: { valid, invalid } };
}
