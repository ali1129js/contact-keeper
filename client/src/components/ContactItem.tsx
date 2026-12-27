import { useState } from "react";
import type { Contact } from "../lib/types";
import { mailtoHref, telHref } from "../lib/contactLinks";
import { formatContactText } from "../lib/contactText";
import { downloadContactVCard } from "../lib/contactVCard";
import { ConfirmDialog } from "./ConfirmDialog";

interface Props {
  contact: Contact;
  onEdit: (c: Contact) => void;
  onDelete: (id: string) => void;
  onDuplicate: (c: Contact) => void;
  editButtonRef?: (button: HTMLButtonElement | null) => void;
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button type="button" className="btn btn-ghost btn-copy" onClick={() => void copy()} aria-label={label}>
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function ContactField({
  icon,
  value,
  href,
  copyLabel,
}: {
  icon: string;
  value: string;
  href: string | null;
  copyLabel: string;
}) {
  return (
    <li className="meta-row">
      <span>
        {icon} {href ? <a href={href}>{value}</a> : value}
      </span>
      <CopyButton value={value} label={copyLabel} />
    </li>
  );
}

export function ContactItem({ contact, onEdit, onDelete, onDuplicate, editButtonRef }: Props) {
  const { name, email, phone, type } = contact;
  const [confirming, setConfirming] = useState(false);
  const [copiedContact, setCopiedContact] = useState(false);
  // CK-22: confirmation of the vCard download, announced in the same polite status.
  const [vCardDownloaded, setVCardDownloaded] = useState(false);
  const mail = email?.trim() ? mailtoHref(email) : null;
  const tel = phone?.trim() ? telHref(phone) : null;

  async function copyContact() {
    try {
      await navigator.clipboard.writeText(formatContactText(contact));
      setVCardDownloaded(false);
      setCopiedContact(true);
      window.setTimeout(() => setCopiedContact(false), 2000);
    } catch {
      setCopiedContact(false);
    }
  }

  function downloadVCard() {
    downloadContactVCard(contact);
    setCopiedContact(false);
    setVCardDownloaded(true);
  }

  return (
    <article className="card" aria-label={name}>
      <header className="card-head">
        <h3>{name}</h3>
        <span className={`badge badge-${type}`}>{type}</span>
      </header>
      <ul className="meta">
        {email ? (
          <ContactField icon="✉" value={email} href={mail} copyLabel={`Copy email ${email}`} />
        ) : null}
        {phone ? (
          <ContactField icon="☎" value={phone} href={tel} copyLabel={`Copy phone ${phone}`} />
        ) : null}
      </ul>
      <div className="actions">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => void copyContact()}
          aria-label={`Copy contact ${name}`}
        >
          {copiedContact ? "Copied" : "Copy"}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={downloadVCard}
          aria-label={`Download ${name} as vCard`}
        >
          vCard
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => onDuplicate(contact)}
          aria-label={`Duplicate ${name}`}
        >
          Duplicate
        </button>
        <button ref={editButtonRef} type="button" className="btn btn-ghost" onClick={() => onEdit(contact)}>
          Edit
        </button>
        <button type="button" className="btn btn-danger" onClick={() => setConfirming(true)}>
          Delete
        </button>
        <span className="sr-only" role="status" aria-live="polite">
          {copiedContact ? "Copied" : vCardDownloaded ? `Downloaded ${name} as vCard` : ""}
        </span>
      </div>
      {confirming ? (
        <ConfirmDialog
          title="Delete contact?"
          message={`Delete ${name}? This cannot be undone.`}
          confirmLabel="Delete contact"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            onDelete(contact._id);
          }}
        />
      ) : null}
    </article>
  );
}
