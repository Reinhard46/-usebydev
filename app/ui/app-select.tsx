"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import "./app-select.css";

type Option<Value extends string> = { value: Value; label: string; prefix?: ReactNode; searchTerms?: string; description?: string; disabled?: boolean };

function optionLabel(option: Option<string>) {
  if (!option.prefix) return option.label;
  return <><span className="app-select-prefix" aria-hidden="true">{option.prefix}</span> {option.label}</>;
}

function searchText(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replaceAll("_", " ");
}

export default function AppSelect<Value extends string>({ id, label, value, options, onChange, disabled, describedBy, withinWorkspace = false, preferAbove = false, searchPlaceholder, menuMaxHeight = 260, emptyMessage = "No matching options." }: {
  id?: string;
  label: string;
  value: Value;
  options: readonly Option<Value>[];
  onChange: (value: Value) => void;
  disabled?: boolean;
  describedBy?: string;
  withinWorkspace?: boolean;
  preferAbove?: boolean;
  searchPlaceholder?: string;
  menuMaxHeight?: number;
  emptyMessage?: string;
}) {
  const listId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLSpanElement>(null);
  const results = useRef<HTMLSpanElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const search = useRef({ text: "", time: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [query, setQuery] = useState("");
  const searchable = Boolean(searchPlaceholder);

  // A selection can change in another tab while the old option is highlighted.
  useLayoutEffect(() => {
    if (!searchable) setOpen(false);
  }, [value, searchable]);

  const selected = options.findIndex((option) => option.value === value);
  const terms = searchText(query.trim()).split(/\s+/).filter(Boolean);
  const matches = searchable && !open ? [] : options.map((option, index) => ({ option, index })).filter(({ option }) => {
    if (!searchable || !terms.length) return true;
    const text = searchText(`${option.label} ${option.description ?? ""} ${option.value} ${option.searchTerms ?? ""}`);
    return terms.every((term) => text.includes(term));
  });
  const enabledMatches = searchable ? matches.filter(({ option }) => !option.disabled).map(({ index }) => index) : [];
  const current = searchable && !enabledMatches.includes(active) ? enabledMatches[0] ?? -1 : active;

  useLayoutEffect(() => {
    const button = trigger.current;
    const list = menu.current;
    if (!open || !button || !list) return;
    if (disabled) {
      setOpen(false);
      return;
    }
    if (!withinWorkspace) list.showPopover();
    const owner = button.closest("dialog[open], .workspace, .project-editor");
    const toolbar = withinWorkspace ? owner?.querySelector(":scope > .topbar") : undefined;
    const viewport = window.visualViewport;

    function place() {
      if (!button || !list) return;
      const rect = button.getBoundingClientRect();
      const bounds = owner?.getBoundingClientRect();
      const gap = 6;
      const top = Math.max((viewport?.offsetTop ?? 0) + gap, (bounds?.top ?? 0) + gap, (toolbar?.getBoundingClientRect().bottom ?? 0) + gap);
      const left = Math.max((viewport?.offsetLeft ?? 0) + gap, (bounds?.left ?? 0) + gap);
      const right = Math.min((viewport?.offsetLeft ?? 0) + (viewport?.width ?? document.documentElement.clientWidth), bounds?.right ?? Infinity) - gap;
      const bottom = Math.min((viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight), bounds?.bottom ?? Infinity) - gap;
      if (rect.bottom <= top || rect.top >= bottom || button.matches(":disabled")) {
        setOpen(false);
        return;
      }
      const below = bottom - rect.bottom - gap;
      const above = rect.top - top - gap;
      const contentHeight = searchable ? (searchInput.current?.offsetHeight ?? 0) + (results.current?.scrollHeight ?? 0) + 16 : list.scrollHeight;
      const flip = preferAbove
        ? above >= Math.min(menuMaxHeight, contentHeight) || above > below
        : below < Math.min(240, contentHeight) && above > below;
      list.style.maxHeight = `${Math.max(0, Math.min(menuMaxHeight, flip ? above : below))}px`;
      if (withinWorkspace) {
        list.dataset.side = flip ? "above" : "below";
      } else {
        const width = Math.min(Math.max(rect.width, 160), right - left);
        list.style.width = `${width}px`;
        list.style.left = `${Math.max(left, Math.min(rect.left, right - width))}px`;
        list.style.top = `${flip ? rect.top - gap - list.offsetHeight : rect.bottom + gap}px`;
      }
    }

    function dismissOutside(event: Event) {
      if (event.target instanceof Node && !button?.contains(event.target) && !list?.contains(event.target)) setOpen(false);
    }

    place();
    searchInput.current?.focus({ preventScroll: true });
    const observer = new ResizeObserver(place);
    observer.observe(button);
    if (owner) observer.observe(owner);
    document.addEventListener("pointerdown", dismissOutside, true);
    document.addEventListener("focusin", dismissOutside);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    viewport?.addEventListener("resize", place);
    viewport?.addEventListener("scroll", place);
    return () => {
      if (!withinWorkspace) list.hidePopover();
      observer.disconnect();
      document.removeEventListener("pointerdown", dismissOutside, true);
      document.removeEventListener("focusin", dismissOutside);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      viewport?.removeEventListener("resize", place);
      viewport?.removeEventListener("scroll", place);
    };
  }, [open, disabled, withinWorkspace, preferAbove, searchable, menuMaxHeight]);

  useLayoutEffect(() => {
    const list = searchable ? results.current : menu.current;
    const option = document.getElementById(`${listId}-${current}`);
    if (!open || !list || !option) return;
    const bounds = list.getBoundingClientRect();
    const row = option.getBoundingClientRect();
    if (row.top < bounds.top) list.scrollTop += row.top - bounds.top;
    if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom;
  }, [current, listId, open, query, searchable]);

  function choose(index: number) {
    const option = options[index];
    if (option && !option.disabled) onChange(option.value);
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function show() {
    setQuery("");
    search.current.text = "";
    setActive(options[selected] && !options[selected].disabled ? selected : options.findIndex((option) => !option.disabled));
    setOpen(true);
  }

  function handleKey(event: KeyboardEvent<HTMLButtonElement>) {
    const { key } = event;
    const enabled = options.flatMap((option, index) => option.disabled ? [] : [index]);
    if (!enabled.length) return;
    if (key === "Tab" && open) {
      setOpen(false);
      return;
    }
    if (key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (open && (key === "Enter" || key === " ")) {
      event.preventDefault();
      choose(active);
    } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(key)) {
      event.preventDefault();
      if (!open) show();
      if (key === "Home" || key === "End") setActive(key === "Home" ? enabled[0] : enabled[enabled.length - 1]);
      else if (open) {
        const next = enabled.indexOf(active) + (key === "ArrowDown" ? 1 : -1);
        setActive(enabled[Math.min(Math.max(next, 0), enabled.length - 1)]);
      }
    } else if (key.length === 1 && key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      const time = Date.now();
      const letter = key.toLocaleLowerCase();
      const earlier = time - search.current.time < 600 ? search.current.text : "";
      const query = earlier === letter ? letter : earlier + letter;
      const start = enabled.indexOf(open ? active : selected);
      const offset = query.length === 1 ? start + 1 : Math.max(start, 0);
      const ordered = enabled.slice(offset).concat(enabled.slice(0, offset));
      const match = ordered.find((index) => options[index].label.toLocaleLowerCase().startsWith(query));
      if (!open) show();
      search.current = { text: query, time };
      if (match !== undefined) setActive(match);
    }
  }

  const expanded = open && !disabled;
  const activeId = expanded && current >= 0 ? `${listId}-${current}` : undefined;
  // Touch also generates a mouse down before click. Keep focus on the trigger or search
  // until the option is chosen, without interfering with touch scrolling.
  const optionRows = matches.map(({ option, index }) => <span key={option.value} id={`${listId}-${index}`} role="option"
    aria-selected={selected === index} aria-disabled={option.disabled || undefined} data-active={current === index}
    onMouseDown={(event) => event.preventDefault()}
    onClick={(event) => {
      event.preventDefault();
      if (!option.disabled) choose(index);
    }}>
    <span>{optionLabel(option)}{option.description && <span className="app-select-description">{option.description}</span>}</span>
    {selected === index && <Check size={14} aria-hidden="true" />}
  </span>);
  return <span className="app-select-field" data-within-workspace={withinWorkspace || undefined}>
    <button ref={trigger} id={id} type="button" className="app-select" role={searchable ? undefined : "combobox"}
      aria-label={searchable && options[selected] ? `${label}: ${options[selected].label}` : label} aria-describedby={describedBy}
      aria-controls={listId} aria-expanded={expanded} aria-haspopup={searchable ? "listbox" : undefined}
      aria-activedescendant={searchable ? undefined : activeId} disabled={disabled}
      onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          if (open) setOpen(false);
          else show();
        }} onKeyDown={searchable ? (event) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          if (!open) show();
        }
      } : handleKey}>
      <span className="app-select-value">{options[selected] ? optionLabel(options[selected]) : "Choose an option"}</span><ChevronDown size={15} aria-hidden="true" />
    </button>
    <span ref={menu} popover={withinWorkspace ? undefined : "manual"} hidden={withinWorkspace ? !expanded : undefined}
      className="app-select-menu" data-searchable={searchable || undefined} id={searchable ? undefined : listId}
      role={searchable ? undefined : "listbox"} aria-label={searchable ? undefined : label}>
      {searchable ? <>
        <input ref={searchInput} type="text" role="combobox" aria-label={searchPlaceholder} placeholder={searchPlaceholder}
          autoComplete="off" aria-controls={listId} aria-expanded={expanded} aria-autocomplete="list" aria-activedescendant={activeId}
          value={query} onChange={(event) => {
            setQuery(event.target.value);
            setActive(-1);
            if (results.current) results.current.scrollTop = 0;
          }} onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
              trigger.current?.focus({ preventScroll: true });
            } else if (event.key === "Enter") {
              event.preventDefault();
              if (current >= 0) choose(current);
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const next = enabledMatches.indexOf(current) + (event.key === "ArrowDown" ? 1 : -1);
              setActive(enabledMatches[Math.min(Math.max(next, 0), enabledMatches.length - 1)] ?? -1);
            }
          }} />
        <span ref={results} className="app-select-results" id={listId} role="listbox" aria-label={label}>{optionRows}</span>
        {expanded && !matches.length && <span className="app-select-empty" role="status">{emptyMessage}</span>}
      </> : optionRows}
    </span>
  </span>;
}
