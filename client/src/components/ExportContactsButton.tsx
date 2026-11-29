import { useState } from "react";
import { api } from "../lib/api";
import { downloadJson } from "../lib/downloadJson";

export const EXPORT_FILENAME = "contact-keeper-export.json";

export function ExportContactsButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onExport() {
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

  return (
    <div className="export-contacts">
      <button type="button" className="btn btn-ghost" onClick={onExport} disabled={busy}>
        {busy ? "Exporting..." : "Export JSON"}
      </button>
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
