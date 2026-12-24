import { useState } from "react";
import { api } from "../lib/api";
import {
  downloadContactsMarkdown,
  formatContactsMarkdown,
  type MarkdownContact,
} from "../lib/contactsMarkdown";
import { downloadJson } from "../lib/downloadJson";
import { downloadCsv, formatContactsCsv } from "../lib/exportContactsCsv";

export const EXPORT_FILENAME = "contact-keeper-export.json";
export const EXPORT_CSV_FILENAME = "contact-keeper-export.csv";

interface Props {
  visibleContacts?: readonly MarkdownContact[];
}

export function ExportContactsButton({ visibleContacts }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState("");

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

  async function onCopyMarkdown() {
    if (!visibleContacts || visibleContacts.length === 0) return;
    setError(null);
    try {
      await navigator.clipboard.writeText(formatContactsMarkdown(visibleContacts));
      setCopyStatus("Copied visible contacts as Markdown");
      window.setTimeout(() => setCopyStatus(""), 2000);
    } catch {
      setCopyStatus("Copy failed");
    }
  }

  function onDownloadMarkdown() {
    if (!visibleContacts || visibleContacts.length === 0) return;
    setError(null);
    downloadContactsMarkdown(visibleContacts);
    setCopyStatus("Downloaded visible contacts as Markdown");
    window.setTimeout(() => setCopyStatus(""), 2000);
  }

  return (
    <div className="export-contacts">
      <button type="button" className="btn btn-ghost" onClick={onExportJson} disabled={busy}>
        {busy ? "Exporting..." : "Export JSON"}
      </button>
      <button type="button" className="btn btn-ghost" onClick={onExportCsv} disabled={busy}>
        {busy ? "Exporting..." : "Export CSV"}
      </button>
      {visibleContacts !== undefined && (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => void onCopyMarkdown()}
          disabled={visibleContacts.length === 0}
        >
          {copyStatus === "Copied visible contacts as Markdown" ? "Copied" : "Copy as Markdown"}
        </button>
      )}
      {visibleContacts !== undefined && (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={onDownloadMarkdown}
          disabled={visibleContacts.length === 0}
        >
          Download .md
        </button>
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {copyStatus}
      </span>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
