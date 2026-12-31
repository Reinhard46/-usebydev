import { useId, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { ChevronRight, Search, X } from "lucide-react";
import { projectPlatforms, type Project } from "./project-data";
import "./project-search.css";

export type ProjectFilter = {
  query: string;
  search: (text: string) => void;
};

export function focusProjectSearch(select = false) {
  const field = document.querySelector<HTMLInputElement>(
    ".sidebar:not([inert]) .project-search input, .workspace:not([inert]) .project-search input",
  );
  if (!field || !field.getClientRects().length) return false;
  field.focus({ preventScroll: !select });
  if (select) field.select();
  return true;
}

export function ProjectSearch({
  query,
  search,
  matches,
  folder,
  clearFolder,
  placeholder = "Search projects",
  showResults,
}: ProjectFilter & {
  matches?: Project[];
  folder?: string;
  clearFolder?: () => void;
  placeholder?: string;
  showResults?: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const resultId = useId();
  const [focused, setFocused] = useState(false);
  const open = focused && !!query.trim() && !!matches;
  function clear() {
    search("");
    input.current?.focus({ preventScroll: true });
  }

  function keys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && query) {
      event.preventDefault();
      clear();
      return;
    }
    if (!open) return;
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(".project-matches :is(a,button)"));
    const index = items.indexOf(event.target as HTMLElement);
    if (event.key === "ArrowDown" || (event.key === "Enter" && event.target === input.current)) {
      event.preventDefault();
      items[index + 1]?.focus();
    } else if (event.key === "ArrowUp" && index >= 0) {
      event.preventDefault();
      (items[index - 1] ?? input.current)?.focus();
    }
  }

  return (
    <div className="project-search" onKeyDown={keys} onFocus={() => setFocused(true)}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
      <Search size={16} aria-hidden />
      <input
        type="search"
        ref={input}
        autoComplete="off"
        aria-label={placeholder}
        aria-controls={open ? resultId : undefined}
        aria-keyshortcuts="Meta+k Control+k"
        placeholder={placeholder}
        value={query}
        onChange={event => search(event.target.value)}
      />
      {query && (
        <button type="button" aria-label="Clear search" className="project-search-clear"
          onMouseDown={event => event.preventDefault()} onClick={clear}>
          <X size={16} aria-hidden />
        </button>
      )}
      {open && matches && (
        <div id={resultId} className="project-matches" onMouseDown={event => {
          // A pointer click must reach the result before the field loses focus.
          if (event.button === 0 && (event.target as Element).closest("a,button")) event.preventDefault();
        }}>
          <p role="status">{matches.length === 0 ? "No matching projects." :
            matches.length === 1 ? "1 project" : matches.length + " projects"}
            {folder && <span className="project-search-folder" title={folder}>Folder · {folder}</span>}
          </p>
          {!matches.length && folder && clearFolder && (
            <button type="button" onClick={() => {
              input.current?.focus({ preventScroll: true });
              clearFolder();
            }}>Search all folders</button>
          )}
          {matches.filter(project => !project.trashed).slice(0, 5).map(project => (
            <Link key={project.id} href={"/projects/" + encodeURIComponent(project.id)} prefetch={false}>
              <span>
                <strong title={project.name}>{project.name}</strong>
                <small>{projectPlatforms(project).map(p => p.name).join(", ") || "Project"}</small>
              </span>
              <ChevronRight size={15} aria-hidden />
            </Link>
          ))}
          {(matches.length > 5 || matches[0]?.trashed) && (
            <button type="button" className="project-search-all" onClick={showResults}>
              {matches[0]?.trashed ? "Show in Trash" : "Show all " + matches.length + " results"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
