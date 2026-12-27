import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { Contact, ContactInput } from "../lib/types";

const EMPTY: ContactInput = { name: "", email: "", phone: "", type: "personal" };

/** CK-23: values copied from an existing contact into the add form. A new nonce refills and refocuses. */
export interface ContactPrefill {
  values: ContactInput;
  nonce: number;
}

interface Props {
  editing: Contact | null;
  prefill?: ContactPrefill | null;
  onSubmit: (data: ContactInput) => Promise<void>;
  onCancel: () => void;
  onEscapeCancel?: () => void;
}

export function ContactForm({ editing, prefill = null, onSubmit, onCancel, onEscapeCancel }: Props) {
  const [form, setForm] = useState<ContactInput>(EMPTY);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (editing) {
      setForm({ name: editing.name, email: editing.email ?? "", phone: editing.phone ?? "", type: editing.type });
    } else if (prefill) {
      setForm(prefill.values);
    } else {
      setForm(EMPTY);
    }
    setError(null);
  }, [editing, prefill]);

  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!editing && prefill) nameRef.current?.focus();
  }, [editing, prefill]);

  const set = <K extends keyof ContactInput>(key: K, value: ContactInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) {
      setError("Name is required");
      return;
    }
    try {
      await onSubmit(form);
      if (!editing) setForm(EMPTY);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save contact");
    }
  }

  // CK-24: Escape inside the form discards an edit; open dialogs get the key first.
  function handleKeyDown(e: KeyboardEvent<HTMLFormElement>) {
    if (e.key !== "Escape" || !editing) return;
    if (e.defaultPrevented || e.nativeEvent.isComposing) return;
    if (!e.currentTarget.contains(e.target as Node)) return;
    if (document.querySelector('[role="dialog"], [role="alertdialog"], dialog[open]')) return;
    e.preventDefault();
    e.stopPropagation();
    (onEscapeCancel ?? onCancel)();
  }

  return (
    <form className="panel" onSubmit={handleSubmit} onKeyDown={handleKeyDown} noValidate>
      <h2>{editing ? "Edit contact" : "Add contact"}</h2>
      {error && (
        <p role="alert" className="alert">
          {error}
        </p>
      )}
      <label>
        Name
        <input ref={nameRef} id="contact-name" className="input" value={form.name} onChange={(e) => set("name", e.target.value)} />
      </label>
      <label>
        Email
        <input className="input" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} />
      </label>
      <label>
        Phone
        <input className="input" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
      </label>
      <fieldset className="radios">
        <legend>Type</legend>
        {(["personal", "professional"] as const).map((t) => (
          <label key={t}>
            <input type="radio" name="type" checked={form.type === t} onChange={() => set("type", t)} /> {t}
          </label>
        ))}
      </fieldset>
      <button className="btn btn-primary" type="submit">
        {editing ? "Update contact" : "Add contact"}
      </button>
      {editing && (
        <button className="btn btn-ghost" type="button" onClick={onCancel}>
          Cancel
        </button>
      )}
    </form>
  );
}
