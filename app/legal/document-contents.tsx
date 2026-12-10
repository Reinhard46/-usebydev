"use client";

import { useId, useState } from "react";
import { List, Search } from "lucide-react";

export type DocumentSectionLink = { id: string; title: string; text?: string };

export default function DocumentContents({ sections }: { sections: DocumentSectionLink[] }) {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const filter = query.trim().toLowerCase();
  const results = filter ? sections.filter(({ title, text }) =>
    title.toLowerCase().includes(filter) || text?.toLowerCase().includes(filter)) : sections;

  return <nav aria-label="On this page">
    {sections.length > 1 && <div className="legal-section-search">
      <label className="sr-only" htmlFor={inputId}>Find in this document</label>
      <Search size={16} aria-hidden="true" />
      <input id={inputId} type="search" placeholder="Find in this document" value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && query) {
            event.stopPropagation();
            setQuery("");
          }
        }} />
    </div>}
    {results.length ? <ul className="legal-nav-list legal-contents-list">
      {results.map(({ id, title }) => <li key={id}>
        <a href={`#${id}`}><List size={16} aria-hidden="true" />{title}</a>
      </li>)}
    </ul> : <p className="legal-search-empty" role="status">No matching sections.</p>}
  </nav>;
}
