"use client";

import { useEffect, useState } from "react";
import { ArrowUp, Check, RotateCcw, Sparkles, Square, X } from "lucide-react";
import { findBriefQuestions } from "./brief-checklist";

type ReviewResult = { key: string; preview: string[]; hasAlternatives: boolean };
export function useSmartReview(active: boolean, brief: string) {
  const [request, setRequest] = useState({ offset: 0, revision: 0 });
  const [stopped, setStopped] = useState(false);
  const [result, setResult] = useState<ReviewResult | null>(null);
  const { offset } = request;
  const key = JSON.stringify([brief, request]);

  useEffect(() => {
    if (!active || stopped) return;

    // Debounce the review while the user types.
    const timer = window.setTimeout(() => {
      const questions = brief.trim() ? findBriefQuestions(brief) : [];
      const preview = questions.slice(0, 2).map((_, index) => questions[(offset + index) % questions.length]);
      setResult({ key, preview, hasAlternatives: questions.length > 2 });
    }, 450);

    return () => window.clearTimeout(timer);
  }, [active, stopped, key, offset, brief]);

  const current = result?.key === key ? result : null;
  const status = stopped ? "stopped" : current ? "ready" : "running";

  function restart(offset: number) {
    setStopped(false);
    setRequest((previous) => ({ offset, revision: previous.revision + 1 }));
  }

  return {
    status,
    preview: current?.preview ?? [],
    canImprove: stopped || Boolean(current?.hasAlternatives),
    start: () => restart(0),
    improve: () => restart(stopped ? offset : offset + 1),
    stop: () => setStopped(true),
  };
}

type SmartReviewProps = {
  review: ReturnType<typeof useSmartReview>;
  hasBrief: boolean;
  canCreate: boolean;
  submitLabel: string;
  onApply: (text: string) => void;
  onCreate: (text: string) => void;
  onClose: () => void;
};

export default function SmartReview({ review, hasBrief, canCreate, submitLabel, onApply, onCreate, onClose }: SmartReviewProps) {
  const running = review.status === "running";
  const stopped = review.status === "stopped";
  const suggestion = review.status === "ready" ? review.preview.join("\n\n") : "";

  return (
    <section id="brief-review" className="smart-review" aria-labelledby="brief-review-heading">
      <header className="smart-review-header">
        <Sparkles size={16} aria-hidden="true" />
        <h2 id="brief-review-heading">Smart Assistant</h2>
        <span aria-live="polite">{running ? "checking…" : stopped ? "stopped" : "ready to use"}</span>
        <div className="smart-header-actions">
          {running && <button type="button" className="secondary smart-stop" onClick={review.stop}><Square size={12} fill="currentColor" aria-hidden="true" />Stop</button>}
          <button type="button" className="icon-button" aria-label="Close Smart Assistant" onClick={onClose}><X size={16} aria-hidden="true" /></button>
        </div>
      </header>
      {running ? (
        <div className="smart-progress" role="status">
          <p><span className="smart-progress-icon"><Sparkles size={17} aria-hidden="true" /></span>Checking your brief<span className="smart-dots" aria-hidden="true">•••</span></p>
          <div className="smart-skeleton" aria-hidden="true"><span /><span /><span /></div>
        </div>
      ) : <>
        <div className="smart-review-preview" aria-live="polite">
          {stopped ? <p>Review stopped. Select Improve again to restart.</p> : review.preview.length > 0
            ? review.preview.map((item) => <p key={item}>{item}</p>)
            : <p>{hasBrief ? "There are no more suggestions from this checklist." : "What app would you like to build, and what should its main screen let people do?"}</p>}
        </div>
        <div className="smart-review-actions">
          <div className="smart-review-buttons">
            <button type="button" className="secondary" disabled={!review.canImprove} onClick={review.improve}><RotateCcw size={15} aria-hidden="true" />Improve again</button>
            <button type="button" className="secondary" disabled={!suggestion} onClick={() => onApply(suggestion)}><Check size={16} aria-hidden="true" />Use in input</button>
            <button type="button" className="secondary smart-create" disabled={!suggestion || !canCreate} onClick={() => onCreate(suggestion)}><ArrowUp size={16} aria-hidden="true" />{submitLabel}</button>
          </div>
        </div>
      </>}
    </section>
  );
}
