"use client";

import { useEffect, useLayoutEffect, useRef, useState, type SetStateAction } from "react";
import { Check, RotateCcw, Sparkles, X } from "lucide-react";
import { findBriefQuestions, getBriefType } from "./brief-checklist";
import { CopyAction } from "./draft-message";
import { conversationReply } from "./project-smart-assistant";
import "./smart-review.css";

const guidance = {
  booking: "Let people choose a service, see available times and confirm their booking. Show a summary before they book.",
  shop: "Let shoppers browse products, check prices and review their basket before checkout.",
  vehicles: "Let visitors filter listings by price and model, compare vehicles and enquire about a specific car.",
  general: "Give the main screen one clear action. Make it easy to complete on a phone and show what happens next.",
};

// Keep the user's requirements intact. Only offer complete prompts that fit the editor.
function suggestedPrompts(brief: string) {
  const idea = brief.trim();
  if (conversationReply(idea, "build")) {
    return ["Help me plan my first project. Ask who it’s for and what it should do, then suggest a simple first version."];
  }
  const type = getBriefType(idea);
  const detail = type === "booking" && /\bbarber(?:shop|s)?\b/i.test(idea)
    ? "Let clients choose a service, pick a barber and book an available time. Show the price before they confirm."
    : guidance[type];
  const request = idea.replace(/^a ((?:booking )?(?:website|site)) for /i, "Build a mobile-friendly $1 for ");
  const sentence = /[.!?]$/.test(request) ? request : request + ".";
  const questions = findBriefQuestions(idea);
  const options = [detail, ...questions].filter((item) => !idea.includes(item));
  return options.map((item) => sentence + " " + item).filter((text) => text.length <= 4000);
}

type Panel = "hint" | "running" | "ready";

export function useSmartReview(suspended: boolean) {
  const composer = useRef<HTMLTextAreaElement>(null);
  const [prompt, update] = useState("");
  const [original, setOriginal] = useState<string>();
  const [panel, setPanel] = useState<Panel>();
  const [index, setIndex] = useState(0);
  const [typing, setTyping] = useState(false);
  const idle = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(idle.current), []);
  useEffect(() => {
    if (suspended) setPanel(undefined);
  }, [suspended]);

  useEffect(() => {
    if (panel !== "hint" && panel !== "running") return;
    const timer = window.setTimeout(() => setPanel(panel === "running" ? "ready" : undefined),
      panel === "running" ? 650 : 6500);
    return () => window.clearTimeout(timer);
  }, [panel]);

  function pulse() {
    window.clearTimeout(idle.current);
    setTyping(true);
    idle.current = window.setTimeout(() => setTyping(false), 850);
  }

  function stopPulse() {
    window.clearTimeout(idle.current);
    setTyping(false);
  }

  function setPrompt(value: SetStateAction<string>, fromInput = false) {
    setPanel(undefined);
    setOriginal(undefined);
    update(value);
    if (fromInput && value) pulse();
    else stopPulse();
  }

  function close() {
    setPanel(undefined);
    stopPulse();
  }

  function toggle() {
    composer.current?.focus({ preventScroll: true });
    if (panel) return close();
    setIndex(0);
    setPanel(prompt.trim() ? "running" : "hint");
    pulse();
  }

  function replace(text: string, undo = false) {
    setOriginal(undo ? undefined : prompt);
    setPanel(undefined);
    update(text);
    composer.current?.focus({ preventScroll: true });
    pulse();
  }

  return {
    composer, prompt, setPrompt, panel, typing, toggle, close, stopPulse,
    edit: (value: string) => setPrompt(value, true),
    undo: original === undefined ? undefined : () => replace(original, true),
    apply: (text: string) => replace(text),
    index, next: () => setIndex((i) => i + 1),
  };
}

export function SmartHint({ onClose }: { onClose: () => void }) {
  const hint = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const node = hint.current;
    const form = node?.closest("form");
    if (!node || !form) return;
    const placeHint = () => {
      const bottom = form.getBoundingClientRect().bottom;
      node.toggleAttribute("data-above", bottom + node.offsetHeight + 40 > window.innerHeight);
    };
    placeHint();
    const area = form.closest(".build");
    area?.addEventListener("scroll", placeHint);
    window.addEventListener("resize", placeHint);
    return () => {
      area?.removeEventListener("scroll", placeHint);
      window.removeEventListener("resize", placeHint);
    };
  }, []);
  return <aside ref={hint} id="brief-hint" className="smart-hint" role="status">
    <Sparkles size={19} aria-hidden="true" />
    <div><strong>Start with a rough idea</strong>
      <p>Type a few words, then tap Smart to turn them into a clear prompt.</p>
    </div>
    <button type="button" className="icon-button" aria-label="Dismiss hint" onClick={onClose}><X size={16} /></button>
  </aside>;
}

export default function SmartReview({ review, onClose }: {
  review: ReturnType<typeof useSmartReview>;
  onClose: () => void;
}) {
  const suggestions = suggestedPrompts(review.prompt);
  const suggestion = suggestions.length ? suggestions[review.index % suggestions.length] : undefined;
  const running = review.panel === "running";
  const card = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const form = card.current?.closest("form");
    const area = form?.closest(".build");
    if (form && area && (form.getBoundingClientRect().bottom > area.getBoundingClientRect().bottom ||
        form.getBoundingClientRect().top < area.getBoundingClientRect().top)) {
      const target = form.clientHeight <= area.clientHeight ? form : card.current;
      target?.scrollIntoView({ block: "nearest" });
    }
  }, []);
  return <section ref={card} id="brief-review" className="smart-review" aria-labelledby="brief-review-heading">
    <header className="smart-review-header">
      <Sparkles size={16} aria-hidden="true" />
      <h2 id="brief-review-heading">{running ? "Refining your idea…" : "Suggested prompt"}</h2>
      {!running && suggestions.length > 1 && <button type="button" className="icon-button" aria-label="Improve again"
        title="Improve again" onClick={review.next}><RotateCcw size={15} /></button>}
      <button type="button" className="icon-button" aria-label="Close Smart Assistant" onClick={onClose}><X size={16} /></button>
    </header>
    <p className="smart-review-preview" role="status" key={review.index}>
      {running ? "Preparing a suggestion…" : suggestion ?? (review.prompt.trim().length > 3750
        ? "Shorten your idea to leave room for suggestions within the 4,000 character limit."
        : "Your prompt already covers the checklist. You can edit or send it as it is.")}
    </p>
    {!running && suggestion && <div className="smart-review-actions">
      <CopyAction key={suggestion} text={suggestion} />
      <button type="button" className="smart-apply" onClick={() => review.apply(suggestion)}>
        <Check size={15} aria-hidden="true" />Use prompt
      </button>
    </div>}
  </section>;
}
