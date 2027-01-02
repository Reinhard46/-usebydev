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
    // Reversed rows start at the bottom. A new hint always comes into view.
    node.scrollTop = 0;
    const area = form.closest(".build");
    const viewport = window.visualViewport;
    const place = () => {
      const top = Math.max(area?.getBoundingClientRect().top ?? 0, viewport?.offsetTop ?? 0);
      const bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
      const bar = footer.getBoundingClientRect();
      const mobile = window.innerWidth <= 620;
      const gap = mobile ? 12 : 20;
      const row = card.offsetHeight + 10;
      // Keep the toolbar usable even if a phone keyboard leaves no room below it.
      const beside = node.getBoundingClientRect().left >= bar.right;
      const below = bottom - gap - (beside ? top : Math.max(top, bar.bottom + 10));
      const above = bar.top - top - 10;
      const lift = below < row - 10 && above > below && bar.top < bottom;
      const room = lift ? above : below;
      const count = Math.max(1, Math.min(mobile ? 3 : 5, Math.floor((room + 10) / row)));
      node.style.maxHeight = `${count * row - 10}px`;
      node.style.bottom = `${Math.max(gap, window.innerHeight - (lift ? bar.top - 10 : bottom - gap))}px`;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(form);
    observer.observe(card);
    area?.addEventListener("scroll", place);
    window.addEventListener("resize", place);
    viewport?.addEventListener("resize", place);
    viewport?.addEventListener("scroll", place);
    return () => {
      observer.disconnect();
      area?.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
      viewport?.removeEventListener("resize", place);
      viewport?.removeEventListener("scroll", place);
    };
  }, [newest]);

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
