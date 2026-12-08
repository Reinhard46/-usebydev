"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { ChevronDown } from "lucide-react";
import type { siteSections } from "../site-content";

type Props = {
  sections: ReturnType<typeof siteSections>;
  section: string;
  onNavigate: (id: string) => void;
};

function sectionPath(id: string) {
  return id ? `/#${id}` : "/";
}

export default function PreviewSectionPicker({ sections, section, onNavigate }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string>();
  const [activeId, setActiveId] = useState<string>();
  const container = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const optionsId = useId();
  const path = section ? sectionPath(section) : "";
  const query = draft?.trim().toLowerCase() ?? "";
  const term = query.replace(/^\/?#?/, "");
  const matches = sections.filter(({ id, name }) => id.includes(term) || name.toLowerCase().includes(term));
  const activeIndex = matches.findIndex(({ id }) => id === activeId);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) close();
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  function close() {
    setOpen(false);
    setDraft(undefined);
    setActiveId(undefined);
  }

  function navigate(id: string) {
    close();
    onNavigate(id);
  }

  function handleKeys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === "Enter" && open) {
      event.preventDefault();
      const exact = draft === undefined
        ? matches.find(({ id }) => id === section)
        : matches.find(({ id, name }) => sectionPath(id) === query || id === term || name.toLowerCase() === term);
      const match = matches[activeIndex] ?? exact ?? matches[0];
      if (match) navigate(match.id);
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (!matches.length) return;
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const next = activeIndex < 0 ? (direction > 0 ? 0 : matches.length - 1) : (activeIndex + direction + matches.length) % matches.length;
      setActiveId(matches[next].id);
    }
  }

  return <div ref={container} className="project-preview-location"
    onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close(); }}>
    <div className="project-preview-path-field" data-open={open}>
      <input ref={input} className="project-preview-path" type="text" value={draft ?? path} role="combobox" aria-label="Preview path"
        aria-autocomplete="list" aria-expanded={open} aria-controls={optionsId}
        aria-activedescendant={open && activeIndex >= 0 ? `${optionsId}-${matches[activeIndex].id}` : undefined}
        autoComplete="off" autoCapitalize="off" spellCheck={false} onKeyDown={handleKeys}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          setDraft(event.target.value);
          setActiveId(undefined);
          setOpen(true);
        }} />
      <span className="project-section-count" aria-hidden="true">{sections.length}</span>
      <button type="button" className="project-preview-path-toggle" aria-label="Preview sections" aria-controls={optionsId}
        aria-expanded={open} tabIndex={-1} onClick={() => {
          input.current?.focus({ preventScroll: true });
          if (open) close();
          else setOpen(true);
        }}><ChevronDown size={14} aria-hidden="true" /></button>
    </div>
    <div className="project-preview-sections" data-open={open} inert={!open}>
      <div id={optionsId} role="listbox" aria-label="Preview sections">
        {matches.map(({ id, name }, index) => <div key={id} id={`${optionsId}-${id}`} role="option"
          aria-selected={activeIndex < 0 ? id === section : index === activeIndex}
          onMouseDown={(event) => event.preventDefault()} onClick={() => navigate(id)}>
          <span>{name}</span><span className="project-preview-path">{sectionPath(id)}</span>
        </div>)}
      </div>
      {!matches.length && <p role="status">No matching sections</p>}
    </div>
  </div>;
}
