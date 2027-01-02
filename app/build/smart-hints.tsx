import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { CopyAction } from "./draft-message";

const message = "Type a rough idea first. Smart will turn it into a clear prompt.";
type Dismiss = (id: number) => void;

function Hint({ id, paused, dismiss }: { id: number; paused: boolean; dismiss: Dismiss }) {
  // Each keyed card keeps its own remaining time even when another click adds a card.
  const remaining = useRef(8000);
  useEffect(() => {
    if (paused) return;
    const start = performance.now();
    const timer = window.setTimeout(() => dismiss(id), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (performance.now() - start));
    };
  }, [id, paused, dismiss]);

  return <li className="smart-hint-slot">
    <div>
      <div className="smart-hint">
        <Check size={18} strokeWidth={2.7} aria-hidden="true" />
        <span>{message}</span>
        <CopyAction text={message} compact />
        <button type="button" aria-label="Dismiss hint" onClick={event => {
          const form = event.currentTarget.form;
          dismiss(id);
          form?.querySelector<HTMLTextAreaElement>("#brief")?.focus({ preventScroll: true });
        }}><X size={17} aria-hidden="true" /></button>
      </div>
    </div>
  </li>;
}

export default function SmartHints({ hints, dismiss }: { hints: number[]; dismiss: Dismiss }) {
  const stack = useRef<HTMLUListElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const newest = hints[0];
  const lastAdded = useRef(0);

  useEffect(() => {
    const visibility = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);

  useLayoutEffect(() => {
    const node = stack.current;
    const form = node?.closest("form");
    const footer = form?.querySelector(".composer-footer");
    const card = node?.querySelector<HTMLElement>(".smart-hint");
    if (!node || !form || !footer || !card) return;
    // A new click returns to the bottom. Expiring cards leave the reader in place.
    if (newest > lastAdded.current) {
      node.scrollTop = 0;
      lastAdded.current = newest;
    }
    const area = form.closest(".build");
    const viewport = window.visualViewport;
    let split: HTMLElement | null = null;
    const place = () => {
      const top = Math.max(area?.getBoundingClientRect().top ?? 0, viewport?.offsetTop ?? 0) + 6;
      const bottom = (viewport ? viewport.offsetTop + viewport.height : window.innerHeight)
        - (window.innerWidth <= 620 || window.innerHeight <= 740 ? 12 : 20);
      const bar = footer.getBoundingClientRect();
      const gap = parseFloat(getComputedStyle(node).rowGap);
      const row = card.offsetHeight + gap;
      const rows = (space: number) => Math.max(0, Math.floor((space + gap) / row));
      let anchor = bottom;
      let capacity = rows(bottom - top);
      let nextSplit: HTMLElement | null = null;
      let extra = 0;

      // Use the whole right edge. Leave a gap only where the toolbar crosses it.
      if (node.getBoundingClientRect().left < bar.right && bar.bottom > top && bar.top < bottom) {
        const below = rows(bottom - bar.bottom - 6);
        const above = rows(bar.top - 6 - top);
        capacity = below + above;
        if (!below && above) {
          anchor = bar.top - 6;
        } else if (below && above && hints.length > below) {
          // The list scrolls upwards from zero in column-reverse order.
          const offset = Math.round(-node.scrollTop / row);
          nextSplit = node.children.item(below + offset) as HTMLElement | null;
          extra = bottom - below * row - (bar.top - 6);
          // Keep the toolbar clickable even as a new card slides past it.
          node.style.setProperty("--toolbar-top", `${bottom - bar.top + 4}px`);
          node.style.setProperty("--toolbar-bottom", `${bottom - bar.bottom - 4}px`);
        }
      }
      node.toggleAttribute("data-split", extra > 0);
      if (split !== nextSplit) split?.style.removeProperty("margin-bottom");
      split = nextSplit;
      if (split) split.style.marginBottom = `${extra}px`;
      node.style.maxHeight = `${Math.max(1, capacity) * row - gap + extra}px`;
      node.style.bottom = `${window.innerHeight - anchor}px`;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(form);
    observer.observe(card);
    node.addEventListener("scroll", place);
    area?.addEventListener("scroll", place);
    window.addEventListener("resize", place);
    viewport?.addEventListener("resize", place);
    viewport?.addEventListener("scroll", place);
    return () => {
      observer.disconnect();
      split?.style.removeProperty("margin-bottom");
      node.removeEventListener("scroll", place);
      area?.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
      viewport?.removeEventListener("resize", place);
      viewport?.removeEventListener("scroll", place);
    };
  }, [newest, hints.length]);

  return <>
    <span className="sr-only" id="brief-hint" role="status">{message}</span>
    <ul ref={stack} id="smart-hints" className="smart-hints" aria-label="Smart hints"
      onPointerEnter={event => { if (event.pointerType !== "touch") setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
      {hints.map(id => <Hint key={id} id={id} dismiss={dismiss} paused={hovered || focused || hidden} />)}
    </ul>
  </>;
}
