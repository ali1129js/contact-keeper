import { useState } from "react";
import { api } from "../lib/api";
import { downloadJson } from "../lib/downloadJson";
import { downloadCsv, formatContactsCsv } from "../lib/exportContactsCsv";

export const EXPORT_FILENAME = "contact-keeper-export.json";
export const EXPORT_CSV_FILENAME = "contact-keeper-export.csv";

export function ExportContactsButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onExportJson() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const data = await api.exportContacts();
      downloadJson(EXPORT_FILENAME, data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  async function onExportCsv() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const data = await api.exportContacts();
      downloadCsv(EXPORT_CSV_FILENAME, formatContactsCsv(data.contacts));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="export-contacts">
      <button type="button" className="btn btn-ghost" onClick={onExportJson} disabled={busy}>
        {busy ? "Exporting..." : "Export JSON"}
      </button>
      <button type="button" className="btn btn-ghost" onClick={onExportCsv} disabled={busy}>
        {busy ? "Exporting..." : "Export CSV"}
      </button>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
