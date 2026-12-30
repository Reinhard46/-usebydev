"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Search, X } from "lucide-react";

type Result = { label: string; href: string; keywords?: string };

export default function ReaderSearch({ links }: { links: Result[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();
  const results = normalizedQuery
    ? links.filter(({ label, keywords }) => label.toLowerCase().includes(normalizedQuery)
      || keywords?.toLowerCase().includes(normalizedQuery))
    : links.slice(0, 6);

  useEffect(() => {
    function onShortcut(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey) || dialog.current?.open) return;
      event.preventDefault();
      trigger.current?.click();
    }
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  return <>
    <button ref={trigger} type="button" className="legal-search-trigger" aria-haspopup="dialog" onClick={() => {
      dialog.current?.showModal();
      input.current?.focus();
    }}>
      <Search size={16} aria-hidden="true" /> Search <kbd aria-hidden="true">⌘ / Ctrl K</kbd>
    </button>
    <dialog ref={dialog} className="legal-search-dialog" aria-labelledby="legal-search-title"
      onClose={() => { setQuery(""); trigger.current?.focus({ preventScroll: true }); }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.currentTarget.close();
      }}
      onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="legal-search-body">
        <header>
          <h2 id="legal-search-title">Search documents and help</h2>
          <button type="button" aria-label="Close search" onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /></button>
        </header>
        <div className="legal-section-search">
          <label className="sr-only" htmlFor="legal-search-query">Search documents and help</label>
          <Search size={16} aria-hidden="true" />
          <input ref={input} id="legal-search-query" type="search" placeholder="Search by title or topic" value={query}
            onChange={(event) => setQuery(event.target.value)} />
        </div>
        {results.length ? <ul className="legal-nav-list legal-search-results">
          {results.map(({ label, href }) => <li key={href}>
            <a href={href} onClick={event => {
              if (!event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey)
                dialog.current?.close();
            }}>
              {label}<ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </li>)}
        </ul> : <p className="legal-search-empty" role="status">No matching documents or help pages.</p>}
      </div>
    </dialog>
  </>;
}
