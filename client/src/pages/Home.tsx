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

type LoadError = "initial" | "more" | "all";

function appendUnique(current: Contact[], extra: Contact[]): Contact[] {
  const seen = new Set(current.map((c) => c._id));
  const added = extra.filter((c) => {
    if (seen.has(c._id)) return false;
    seen.add(c._id);
    return true;
  });
  return [...current, ...added];
}

export function Home() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingAll, setLoadingAll] = useState(false);
  const [loadError, setLoadError] = useState<LoadError | null>(null);
  const [retrying, setRetrying] = useState(false);
  // Synchronous lock: a second click before React re-renders must not start another request.
  const loadLock = useRef(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [prefill, setPrefill] = useState<ContactPrefill | null>(null);
  const prefillNonce = useRef(0);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [helpOpen, setHelpOpen] = useState(false);
  const filterRef = useRef<HTMLInputElement>(null);
  const editButtons = useRef(new Map<string, HTMLButtonElement>());
  // CK-29: the text filter is sent to the server after a short debounce.
  const [debouncedQuery, setDebouncedQuery] = useState("");
  // Responses to outdated requests are ignored by comparing this request number.
  const requestSeq = useRef(0);
  const filtersRef = useRef({ q: "", type: "all" as TypeFilter });

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim().slice(0, 100)), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const serverFilters = useCallback(
    () => ({ q: filtersRef.current.q, type: filtersRef.current.type }),
    [],
  );

  useEffect(() => {
    filtersRef.current = { q: debouncedQuery, type: typeFilter };
    const seq = ++requestSeq.current;
    setLoading(true);
    async function loadFiltered() {
      try {
        const page = await api.listContacts({
          limit: CONTACT_PAGE_SIZE,
          offset: 0,
          q: debouncedQuery,
          type: typeFilter,
        });
        if (seq !== requestSeq.current) return;
        setContacts(page.contacts);
        setTotal(page.total);
        setLoadError(null);
      } catch {
        if (seq !== requestSeq.current) return;
        setLoadError("initial");
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    }
    void loadFiltered();
  }, [debouncedQuery, typeFilter]);


  /** Reloads the first page of the current filters after a create, edit or delete. */
  async function refreshFiltered() {
    const seq = ++requestSeq.current;
    try {
      const page = await api.listContacts({ limit: CONTACT_PAGE_SIZE, offset: 0, ...serverFilters() });
      if (seq !== requestSeq.current) return;
      setContacts(page.contacts);
      setTotal(page.total);
    } catch {
      if (seq === requestSeq.current) setLoadError("initial");
    }
  }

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
    if (loadLock.current || loadingMore || loadingAll || loadError === "initial") return;
    if (!hasMore) return;
    loadLock.current = true;
    setLoadingMore(true);
    try {
      const seq = requestSeq.current;
      const page = await api.listContacts({ limit: CONTACT_PAGE_SIZE, offset: contacts.length, ...serverFilters() });
      if (seq !== requestSeq.current) return;
      setContacts((cs) => appendUnique(cs, page.contacts));
      setTotal(page.total);
      setLoadError(null);
    } catch {
      setLoadError("more");
    } finally {
      loadLock.current = false;
      setLoadingMore(false);
    }
  }

  // CK-21: fetch every remaining contact in pages of at most 100, appending without duplicates.
  async function loadAll() {
    if (loadLock.current || loadingAll || loadingMore || !hasMore || loadError === "initial") return;
    loadLock.current = true;
    setLoadingAll(true);
    const seq = requestSeq.current;
    try {
      let offset = contacts.length;
      let knownTotal = total;
      const fetched: Contact[] = [];
      while (offset < knownTotal) {
        const page = await api.listContacts({ limit: LOAD_ALL_PAGE_SIZE, offset, ...serverFilters() });
        knownTotal = page.total;
        if (page.contacts.length === 0) break;
        fetched.push(...page.contacts);
        offset += page.contacts.length;
      }
      if (seq !== requestSeq.current) return;
      setContacts((cs) => appendUnique(cs, fetched));
      setTotal(knownTotal);
      setLoadError(null);
    } catch {
      setLoadError("all");
    } finally {
      loadLock.current = false;
      setLoadingAll(false);
    }
  }

  // CK-27: repeat the failed action; the server's error details are never shown.
  async function retryLoad() {
    if (!loadError || loadLock.current) return;
    setRetrying(true);
    try {
      if (loadError === "initial") {
        loadLock.current = true;
        try {
          const seq = requestSeq.current;
          const page = await api.listContacts({ limit: CONTACT_PAGE_SIZE, offset: 0, ...serverFilters() });
          if (seq !== requestSeq.current) return;
          setContacts(page.contacts);
          setTotal(page.total);
          setEditing((current) =>
            current && page.contacts.some((c) => c._id === current._id) ? current : null,
          );
          setLoadError(null);
        } catch {
          setLoadError("initial");
        } finally {
          loadLock.current = false;
        }
      } else if (!hasMore) {
        setLoadError(null);
      } else if (loadError === "more") {
        await loadMore();
      } else {
        await loadAll();
      }
    } finally {
      setRetrying(false);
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
      // With active filters the server decides whether the contact still matches.
      if (serverFiltersActive()) await refreshFiltered();
      else setContacts((cs) => cs.map((c) => (c._id === updated._id ? updated : c)));
      setEditing(null);
    } else {
      const created = await api.createContact(data);
      if (serverFiltersActive()) await refreshFiltered();
      else {
        setContacts((cs) => [created, ...cs]);
        setTotal((n) => n + 1);
      }
      setPrefill(null);
    }
  }

  async function remove(id: string) {
    await api.deleteContact(id);
    if (serverFiltersActive()) await refreshFiltered();
    else {
      setContacts((cs) => cs.filter((c) => c._id !== id));
      setTotal((n) => Math.max(0, n - 1));
    }
    if (editing?._id === id) setEditing(null);
  }

  function serverFiltersActive() {
    return filtersRef.current.q !== "" || filtersRef.current.type !== "all";
  }

  const countLabel = filterActive
    ? `${total} match${total === 1 ? "" : "es"} across all contacts (${contacts.length} loaded)`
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
            {!loading && loadError !== "initial" && (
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
        {loadError ? (
          <div className="alert load-error" role="alert">
            <p>{loadError === "initial" ? "Could not load contacts." : "Could not load more contacts."}</p>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void retryLoad()}
              disabled={retrying || loadingMore || loadingAll}
            >
              {retrying ? "Retrying..." : "Retry"}
            </button>
          </div>
        ) : null}
        {loading ? (
          <p className="muted">Loading contacts...</p>
        ) : visible.length === 0 ? (

          loadError === "initial" && contacts.length === 0 ? null : (
            <p className="muted">{contacts.length ? "No contacts match your filter." : "No contacts yet. Add one!"}</p>
          )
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
        {!loading && hasMore && loadError !== "initial" ? (
          <div className="load-more-row">
            <button
              type="button"
              className="btn btn-ghost load-more"
              onClick={() => void loadMore()}
              disabled={loadingMore || loadingAll || retrying}
            >
              {loadingMore ? "Loading..." : `Load more (${total - contacts.length} remaining)`}
            </button>
            <button
              type="button"
              className="btn btn-ghost load-all"
              onClick={() => void loadAll()}
              disabled={loadingMore || loadingAll || retrying}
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
