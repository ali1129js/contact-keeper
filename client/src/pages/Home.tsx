import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ContactFilter, filterContacts } from "../components/ContactFilter";
import { ExportContactsButton } from "../components/ExportContactsButton";
import { ImportContactsButton } from "../components/ImportContactsButton";
import { ContactForm, type ContactPrefill } from "../components/ContactForm";
import { ContactItem } from "../components/ContactItem";
import { ShortcutsHelpDialog } from "../components/ShortcutsHelpDialog";
import { resolveShortcut } from "../lib/shortcuts";
import { api } from "../lib/api";
import { TYPE_FILTERS, TYPE_FILTER_LABELS, filterByType, type TypeFilter } from "../lib/contactTypeFilter";
import type { Contact, ContactInput } from "../lib/types";

/** Small enough that the six-contact demo seed needs a second page. */
export const CONTACT_PAGE_SIZE = 5;

/** CK-21: largest page the server allows (MAX_CONTACT_LIMIT), used by Load all. */
export const LOAD_ALL_PAGE_SIZE = 100;

export function Home() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingAll, setLoadingAll] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [prefill, setPrefill] = useState<ContactPrefill | null>(null);
  const prefillNonce = useRef(0);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [helpOpen, setHelpOpen] = useState(false);
  const filterRef = useRef<HTMLInputElement>(null);
  const editButtons = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    api
      .listContacts({ limit: CONTACT_PAGE_SIZE, offset: 0 })
      .then((page) => {
        setContacts(page.contacts);
        setTotal(page.total);
      })
      .finally(() => setLoading(false));
  }, []);


  const closeHelp = useCallback(() => setHelpOpen(false), []);

  // CK-17 keyboard shortcuts: ? help, / filter, n new contact.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const action = resolveShortcut(event, event.target);
      if (!action) return;
      const dialogOpen = document.querySelector('[role="dialog"]') !== null;
      if (helpOpen) {
        // While the help is open, ? closes it again; other shortcuts wait.
        if (action === "help") {
          event.preventDefault();
          setHelpOpen(false);
        }
        return;
      }
      // Leave keys alone while the delete confirmation or import preview is open.
      if (dialogOpen) return;
      event.preventDefault();
      if (action === "help") setHelpOpen(true);
      else if (action === "filter") filterRef.current?.focus();
      else if (action === "new") {
        setEditing(null);
        setPrefill(null);
        document.getElementById("contact-name")?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [helpOpen]);

  const visible = useMemo(
    () => filterByType(filterContacts(contacts, query), typeFilter),
    [contacts, query, typeFilter],
  );
  const filterActive = query.trim() !== "" || typeFilter !== "all";

  // CK-20: reset both filters and put focus back in the text filter.
  function clearFilters() {
    setQuery("");
    setTypeFilter("all");
    filterRef.current?.focus();
  }
  const hasMore = contacts.length < total;

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const page = await api.listContacts({ limit: CONTACT_PAGE_SIZE, offset: contacts.length });
      setContacts((cs) => [...cs, ...page.contacts]);
      setTotal(page.total);
    } finally {
      setLoadingMore(false);
    }
  }

  // CK-21: fetch every remaining contact in pages of at most 100, appending without duplicates.
  async function loadAll() {
    if (loadingAll || loadingMore || !hasMore) return;
    setLoadingAll(true);
    try {
      let offset = contacts.length;
      let knownTotal = total;
      const fetched: Contact[] = [];
      while (offset < knownTotal) {
        const page = await api.listContacts({ limit: LOAD_ALL_PAGE_SIZE, offset });
        knownTotal = page.total;
        if (page.contacts.length === 0) break;
        fetched.push(...page.contacts);
        offset += page.contacts.length;
      }
      setContacts((cs) => {
        const seen = new Set(cs.map((c) => c._id));
        const extra = fetched.filter((c) => {
          if (seen.has(c._id)) return false;
          seen.add(c._id);
          return true;
        });
        return [...cs, ...extra];
      });
      setTotal(knownTotal);
    } finally {
      setLoadingAll(false);
    }
  }

  // CK-23: copy a contact into the add form (never edit mode) so a similar contact is quick to add.
  function duplicate(contact: Contact) {
    prefillNonce.current += 1;
    setEditing(null);
    setPrefill({
      values: {
        name: contact.name,
        email: contact.email ?? "",
        phone: contact.phone ?? "",
        type: contact.type,
      },
      nonce: prefillNonce.current,
    });
  }

  // CK-24: cancel like the Cancel button, then return to the contact that was being edited.
  function cancelEditWithEscape() {
    const id = editing?._id;
    setEditing(null);
    setPrefill(null);
    if (id) editButtons.current.get(id)?.focus();
  }

  function startEdit(contact: Contact) {
    setPrefill(null);
    setEditing(contact);
  }

  async function save(data: ContactInput) {
    if (editing) {
      const updated = await api.updateContact(editing._id, data);
      setContacts((cs) => cs.map((c) => (c._id === updated._id ? updated : c)));
      setEditing(null);
    } else {
      const created = await api.createContact(data);
      setContacts((cs) => [created, ...cs]);
      setTotal((n) => n + 1);
      setPrefill(null);
    }
  }

  async function remove(id: string) {
    await api.deleteContact(id);
    setContacts((cs) => cs.filter((c) => c._id !== id));
    setTotal((n) => Math.max(0, n - 1));
    if (editing?._id === id) setEditing(null);
  }

  const countLabel = filterActive
    ? `${visible.length} match${visible.length === 1 ? "" : "es"} in ${contacts.length} loaded (${total} total)`
    : `${contacts.length} of ${total} contact${total === 1 ? "" : "s"}`;

  return (
    <div className="grid">
      <ContactForm
        editing={editing}
        prefill={prefill}
        onSubmit={save}
        onEscapeCancel={cancelEditWithEscape}
        onCancel={() => {
          setEditing(null);
          setPrefill(null);
        }}
      />
      <section>
        <div className="list-toolbar">
          <div className="list-filter-row">
            <ContactFilter ref={filterRef} value={query} onChange={setQuery} />
            <select
              className="input type-filter"
              aria-label="Filter by type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
            >
              {TYPE_FILTERS.map((t) => (
                <option key={t} value={t}>
                  {TYPE_FILTER_LABELS[t]}
                </option>
              ))}
            </select>
            {filterActive ? (
              <button type="button" className="btn btn-ghost clear-filters" onClick={clearFilters}>
                Clear filters
              </button>
            ) : null}
          </div>
          <div className="list-toolbar-meta">
            {!loading && (
              <p className="muted list-count" aria-live="polite">
                {countLabel}
              </p>
            )}
            <button type="button" className="btn btn-ghost print-btn" onClick={() => window.print()}>
              Print
            </button>
            <button
              type="button"
              className="btn btn-ghost shortcuts-btn"
              onClick={() => setHelpOpen(true)}
              aria-haspopup="dialog"
              title="Keyboard shortcuts (?)"
            >
              Shortcuts
            </button>
            <ExportContactsButton visibleContacts={visible} />
            <ImportContactsButton
              onImported={(created) => {
                setContacts((cs) => [...created.slice().reverse(), ...cs]);
                setTotal((n) => n + created.length);
              }}
            />
          </div>
        </div>
        {loading ? (
          <p className="muted">Loading contacts...</p>
        ) : visible.length === 0 ? (
          <p className="muted">{contacts.length ? "No contacts match your filter." : "No contacts yet. Add one!"}</p>
        ) : (
          <div className="list">
            {visible.map((c) => (
              <ContactItem
                key={c._id}
                contact={c}
                onEdit={startEdit}
                onDelete={remove}
                onDuplicate={duplicate}
                editButtonRef={(button) => {
                  if (button) editButtons.current.set(c._id, button);
                  else editButtons.current.delete(c._id);
                }}
              />
            ))}
          </div>
        )}
        {!loading && hasMore ? (
          <div className="load-more-row">
            <button
              type="button"
              className="btn btn-ghost load-more"
              onClick={loadMore}
              disabled={loadingMore || loadingAll}
            >
              {loadingMore ? "Loading..." : `Load more (${total - contacts.length} remaining)`}
            </button>
            <button
              type="button"
              className="btn btn-ghost load-all"
              onClick={loadAll}
              disabled={loadingMore || loadingAll}
            >
              {loadingAll ? "Loading..." : `Load all (${total - contacts.length} remaining)`}
            </button>
          </div>
        ) : null}
      </section>
      {helpOpen ? <ShortcutsHelpDialog onClose={closeHelp} /> : null}
    </div>
  );
}
