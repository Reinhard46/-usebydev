import { useRef } from "react";
import { Search, X } from "lucide-react";
import "./project-search.css";

export type ProjectFilter = {
  query: string;
  search: (text: string) => void;
};

export function focusProjectSearch(select = false) {
  const field = document.querySelector<HTMLInputElement>(
    ".workspace:not([inert]) .project-search input",
  );
  if (!field || !field.getClientRects().length) return false;
  field.focus({ preventScroll: !select });
  if (select) field.select();
  return true;
}

export function ProjectSearch({ query, search, placeholder }: ProjectFilter & { placeholder: string }) {
  const input = useRef<HTMLInputElement>(null);
  function clear() {
    search("");
    input.current?.focus({ preventScroll: true });
  }

  return (
    <div className="project-search">
      <Search size={16} aria-hidden />
      <input
        type="search"
        ref={input}
        autoComplete="off"
        aria-label={placeholder}
        aria-keyshortcuts="Meta+k Control+k"
        placeholder={placeholder}
        value={query}
        onChange={event => search(event.target.value)}
        onKeyDown={event => {
          if (event.key === "Escape" && !event.nativeEvent.isComposing && query) {
            event.preventDefault();
            clear();
          }
        }}
      />
      {query && (
        <button type="button" aria-label="Clear search" className="project-search-clear"
          onMouseDown={event => event.preventDefault()} onClick={clear}>
          <X size={16} aria-hidden />
        </button>
      )}
    </div>
  );
}
