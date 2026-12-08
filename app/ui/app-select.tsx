"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Check, ChevronDown } from "lucide-react";
import "./app-select.css";

type Option<Value extends string> = { value: Value; label: string; disabled?: boolean };

export default function AppSelect<Value extends string>({ id, label, value, options, onChange, disabled, describedBy, withinWorkspace = false }: {
  id?: string;
  label: string;
  value: Value;
  options: readonly Option<Value>[];
  onChange: (value: Value) => void;
  disabled?: boolean;
  describedBy?: string;
  withinWorkspace?: boolean;
}) {
  const listId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLSpanElement>(null);
  const search = useRef({ text: "", time: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const selected = options.findIndex((option) => option.value === value);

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
      const flip = below < Math.min(240, list.scrollHeight) && above > below;
      list.style.maxHeight = `${Math.max(0, Math.min(260, flip ? above : below))}px`;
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
  }, [open, disabled, withinWorkspace]);

  useLayoutEffect(() => {
    const list = menu.current;
    const option = list?.children[active] as HTMLElement | undefined;
    if (!open || !list || !option) return;
    if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
    const end = option.offsetTop + option.offsetHeight;
    if (end > list.scrollTop + list.clientHeight) list.scrollTop = end - list.clientHeight;
  }, [active, open]);

  function choose(index: number) {
    const option = options[index];
    if (option && !option.disabled) onChange(option.value);
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function show() {
    search.current.text = "";
    setActive(options[selected] && !options[selected].disabled ? selected : options.findIndex((option) => !option.disabled));
    setOpen(true);
  }

  function handleKey(event: KeyboardEvent<HTMLButtonElement>) {
    const { key } = event;
    const enabled = options.flatMap((option, index) => option.disabled ? [] : [index]);
    if (!enabled.length) return;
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
  return <span className="app-select-field" data-within-workspace={withinWorkspace || undefined}>
    <button ref={trigger} id={id} type="button" className="app-select" role="combobox" aria-label={label} aria-describedby={describedBy}
      aria-controls={listId} aria-expanded={expanded} aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
      disabled={disabled} onClick={() => open ? setOpen(false) : show()} onKeyDown={handleKey}>
      <span className="app-select-value">{options[selected]?.label ?? "Choose an option"}</span><ChevronDown size={15} aria-hidden="true" />
    </button>
    <span ref={menu} popover={withinWorkspace ? undefined : "manual"} hidden={withinWorkspace ? !expanded : undefined}
      className="app-select-menu" id={listId} role="listbox" aria-label={label}>
      {options.map((option, index) => <span key={option.value} id={`${listId}-${index}`} role="option"
        aria-selected={selected === index} aria-disabled={option.disabled || undefined} data-active={active === index}
        onPointerDown={(event) => { if (event.pointerType === "mouse") event.preventDefault(); }}
        onClick={(event) => {
          event.preventDefault();
          if (!option.disabled) choose(index);
        }}>
        <span>{option.label}</span>{selected === index && <Check size={14} aria-hidden="true" />}
      </span>)}
    </span>
  </span>;
}
