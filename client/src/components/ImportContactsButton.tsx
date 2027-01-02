import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { api } from "../lib/api";
import {
  parseContactsJson,
  planContactImport,
  readFileText,
  type ExistingContactLike,
  type ImportPlan,
} from "../lib/importContacts";
import type { Contact } from "../lib/types";
import { parseContactsCsv } from "../lib/importContactsCsv";
import csvHeaders from "../lib/csvHeaders.json";
import { parseContactsVCard } from "../lib/importContactsVCard";
import vcardLimits from "../lib/vcardLimits.json";

interface Props {
  onImported: (created: Contact[]) => void;
  loadExisting?: () => Promise<ExistingContactLike[]>;
}

export function ImportContactsButton({ onImported, loadExisting }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const vcardInputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [plan, setPlan] = useState<ImportPlan | null>(null);

  useEffect(() => {
    if (plan) cancelRef.current?.focus();
  }, [plan]);

  async function onFileChange(event: ChangeEvent<HTMLInputElement>, format: "json" | "csv" | "vcard" = "json") {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busy || saving) return;

    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      if (format === "csv" && file.size > csvHeaders.maxBytes) {
        setError("The CSV file is too large. Choose a file of 2 MB or less.");
        return;
      }
      if (format === "vcard" && file.size > vcardLimits.maxBytes) {
        setError("The vCard file is too large. Choose a file of 2 MB or less.");
        return;
      }
      const raw = await readFileText(file);
      const parsed =
        format === "vcard"
          ? parseContactsVCard(raw)
          : format === "csv"
            ? parseContactsCsv(raw)
            : parseContactsJson(raw);
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      const existing = loadExisting
        ? await loadExisting()
        : (await api.exportContacts()).contacts;
      const nextPlan = planContactImport(parsed.data, existing);
      setPlan(nextPlan);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  async function onConfirmImport() {
    if (!plan || saving || plan.toImport.length === 0) return;
    setSaving(true);
    setError(null);
    const created: Contact[] = [];
    try {
      for (const item of plan.toImport) {
        const saved = await api.createContact(item);
        created.push(saved);
      }
      onImported(created);
      const skipped = plan.duplicates.length + plan.invalid.length;
      setStatus(
        skipped > 0
          ? `Imported ${created.length} contact${created.length === 1 ? "" : "s"} (${skipped} skipped).`
          : `Imported ${created.length} contact${created.length === 1 ? "" : "s"}.`,
      );
      setPlan(null);
    } catch (err) {
      if (created.length > 0) onImported(created);
      setError(err instanceof Error ? err.message : "Import failed while saving");
      setPlan(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="import-contacts">
      <button
        type="button"
        className="btn btn-ghost"
        onClick={() => fileInputRef.current?.click()}
        disabled={busy || saving}
      >
        {busy ? "Checking..." : "Import JSON"}
      </button>
      <button
        type="button"
        className="btn btn-ghost"
        onClick={() => csvInputRef.current?.click()}
        disabled={busy || saving}
      >
        Import CSV
      </button>
      <button
        type="button"
        className="btn btn-ghost"
        onClick={() => vcardInputRef.current?.click()}
        disabled={busy || saving}
      >
        Import vCard
      </button>
      <input
        ref={vcardInputRef}
        type="file"
        accept="text/vcard,text/x-vcard,.vcf"
        aria-label="Import contacts vCard"
        style={{ display: "none" }}
        onChange={(e) => {
          void onFileChange(e, "vcard");
        }}
      />
      <input
        ref={csvInputRef}
        type="file"
        accept="text/csv,.csv"
        aria-label="Import contacts CSV"
        style={{ display: "none" }}
        onChange={(e) => {
          void onFileChange(e, "csv");
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        aria-label="Import contacts JSON"
        style={{ display: "none" }}
        onChange={(e) => {
          void onFileChange(e);
        }}
      />
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
      {status ? (
        <p className="muted" role="status">
          {status}
        </p>
      ) : null}
      {plan ? (
        <div
          className="dialog-backdrop"
          onClick={() => {
            if (!saving) setPlan(null);
          }}
        >
          <div
            className={plan.format === "vcard" ? "dialog card dialog-vcard" : "dialog card"}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Escape" && !saving) {
                e.stopPropagation();
                setPlan(null);
              }
            }}
          >
            <h2 id={titleId}>Import contacts preview</h2>
            <p>
              <strong>{plan.toImport.length}</strong> ready to import ·{" "}
              <strong>{plan.duplicates.length}</strong> duplicate{plan.duplicates.length === 1 ? "" : "s"} skipped ·{" "}
              <strong>{plan.invalid.length}</strong> invalid row{plan.invalid.length === 1 ? "" : "s"}
            </p>
            {plan.toImport.length > 0 ? (
              <ul>
                {plan.toImport.slice(0, 5).map((item, idx) => (
                  <li key={`${item.name}-${item.email ?? idx}`}>
                    {item.name}
                    {item.email ? ` (${item.email})` : ""}
                  </li>
                ))}
                {plan.toImport.length > 5 ? (
                  <li>...and {plan.toImport.length - 5} more</li>
                ) : null}
              </ul>
            ) : (
              <p className="muted">No new contacts to import.</p>
            )}
            {plan.invalid.length > 0 ? (
              <p className="alert" role="alert">
                Skipped invalid rows: {plan.invalid.slice(0, plan.format === "vcard" ? undefined : 3).map((r) => r.reason).join("; ")}
              </p>
            ) : null}
            {plan.warnings && plan.warnings.length > 0 ? (
              <div>
                <p>Extra contact details:</p>
                <ul aria-label="Extra contact details">
                  {plan.warnings.map((warning) => (
                    <li key={warning.index}>{warning.reason}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="dialog-actions">
              <button
                type="button"
                className="btn btn-ghost"
                ref={cancelRef}
                disabled={saving}
                onClick={() => setPlan(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving || plan.toImport.length === 0}
                onClick={() => {
                  void onConfirmImport();
                }}
              >
                {saving
                  ? "Importing..."
                  : `Import ${plan.toImport.length} contact${plan.toImport.length === 1 ? "" : "s"}`}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
