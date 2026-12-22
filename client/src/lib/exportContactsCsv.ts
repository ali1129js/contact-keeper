import type { ContactExportItem } from "./types";

const FORMULA_PREFIX = /^[=+\-@]/;

export function escapeCsvCell(value: string): string {
  const safe = FORMULA_PREFIX.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function formatContactsCsv(contacts: ContactExportItem[]): string {
  const header = ["name", "email", "phone", "type", "createdAt", "updatedAt"].join(",");
  const rows = contacts.map((c) =>
    [c.name, c.email ?? "", c.phone ?? "", c.type, c.createdAt, c.updatedAt]
      .map((cell) => escapeCsvCell(String(cell)))
      .join(","),
  );
  return [header, ...rows].join("\r\n");
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
