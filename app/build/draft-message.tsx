"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy, MessageSquarePlus, MessageSquareText, Square, ThumbsDown, ThumbsUp, Undo2, Volume2, X } from "lucide-react";
import "./draft-message.css";

export type DraftFeedback = { rating?: "up" | "down"; note?: string };
export type ReplyStage = "waiting" | "revealing";
export type DraftActions = {
  replyStage?: ReplyStage;
  feedback: Record<number, DraftFeedback>;
  onFeedback: (index: number, feedback: DraftFeedback) => void;
  onPrompt: (index: number, kind: "follow" | "restore") => void;
};

export function useDraftReader() {
  const current = useRef<SpeechSynthesisUtterance | null>(null);
  const [reading, setReading] = useState<number>();
  const [failed, setFailed] = useState<number>();

  function stop() {
    if (!current.current) return;
    current.current = null;
    window.speechSynthesis.cancel();
  }

  useLayoutEffect(() => stop, []);

  function toggle(index: number, text: string) {
    stop();
    setFailed(undefined);
    setReading(undefined);
    if (reading === index) return;
    try {
      const speech = window.speechSynthesis;
      if (!speech) throw new Error();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = document.documentElement.lang || "en-GB";
      utterance.onend = utterance.onerror = (event) => {
        if (current.current !== utterance) return;
        current.current = null;
        setReading(undefined);
        if (event.type === "error") setFailed(index);
      };
      current.current = utterance;
      setReading(index);
      speech.speak(utterance);
    } catch {
      current.current = null;
      setReading(undefined);
      setFailed(index);
    }
  }
  return { reading, failed, toggle };
}

export function CopyAction({ text, compact = false }: { text: string; compact?: boolean }) {
  const [status, setStatus] = useState<"copied" | "error">();
  const timer = useRef<number | undefined>(undefined);
  const attempt = useRef(0);
  useLayoutEffect(() => () => {
    attempt.current++;
    window.clearTimeout(timer.current);
  }, []);

  async function copy() {
    const current = ++attempt.current;
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      // A denied clipboard request can still be retried.
    }
    if (current !== attempt.current) return;
    setStatus(copied ? "copied" : "error");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus(undefined), 2400);
  }
  const label = status === "copied" ? "Copied" : compact ? "Copy message" : "Copy";
  const Icon = status === "copied" ? Check : Copy;
  return <>
    <button type="button" aria-label={label} onClick={copy}>
      <Icon size={14} aria-hidden="true" />{!compact && <span>{label}</span>}
    </button>
    {status && <span role="status" className={status === "copied" ? "sr-only" : "draft-error"}>
      {status === "copied" ? "Copied" : "Select the text and copy it manually."}
    </span>}
  </>;
}

function DraftReview({ question, reply, note, onNote, onClose }: {
  question: string; reply: string; note: string; onNote: (value: string) => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const panel = dialog.current;
    panel?.showModal();
    return () => panel?.close();
  }, []);
  return <dialog ref={dialog} className="account-dialog draft-review" aria-labelledby="draft-review-title"
    onCancel={(event) => event.stopPropagation()} onClose={(event) => {
      event.stopPropagation();
      if (!event.currentTarget.open) onClose();
    }}>
    <header className="account-dialog-heading">
      <h2 id="draft-review-title">Review reply</h2>
      <button type="button" className="icon-button" aria-label="Close review" onClick={() => dialog.current?.close()}><X size={18} /></button>
    </header>
    <div className="draft-review-text" tabIndex={0}>
      <strong>{question}</strong>
      <p>{reply}</p>
    </div>
    <label htmlFor="draft-note">Private note</label>
    <textarea id="draft-note" value={note} placeholder="What would you change?" maxLength={2000}
      onChange={(event) => onNote(event.target.value)} />
    <small>Kept with this draft in this tab.</small>
    <div className="account-dialog-actions">
      <button type="button" className="secondary" onClick={() => dialog.current?.close()}>Done</button>
    </div>
  </dialog>;
}

export function DraftMessage({ index, question, reply, time, actions, reader, pending, children }: {
  pending?: string;
  index: number; question: string; reply: string; time?: ReactNode; actions: DraftActions;
  reader: ReturnType<typeof useDraftReader>; children: ReactNode;
}) {
  const [review, setReview] = useState(false);
  const feedback = actions.feedback[index] ?? {};
  const reading = reader.reading === index;
  const ReadIcon = reading ? Square : Volume2;
  const restore = () => actions.onPrompt(index, "restore");
  function rate(rating: DraftFeedback["rating"]) {
    actions.onFeedback(index, { ...feedback, rating: feedback.rating === rating ? undefined : rating });
  }

  return <div className="draft-exchange">
    <p className="draft-question">{question}</p>
    <div className="draft-actions draft-sent" role="group" aria-label="Your message">
      {time}
      <CopyAction text={question} compact />
      <button type="button" aria-label="Restore message" onClick={restore}><Undo2 size={14} /></button>
    </div>
    <div className="draft-answer">
      <Image src="/favicon.svg" alt="UseByDev" width={28} height={28} />
      {pending ? <div className="draft-waiting" role="status">
        {pending}
        <span aria-hidden="true"><i /><i /><i /></span>
      </div> : <div>
        {children}
        <div className="draft-actions" role="group" aria-label="Reply actions">
          {time}
          <CopyAction text={reply} />
          <button type="button" aria-label={reading ? "Stop reading" : "Read"} onClick={() => reader.toggle(index, reply)}>
            <ReadIcon size={14} aria-hidden="true" /><span>{reading ? "Stop" : "Read"}</span>
          </button>
          <button type="button" aria-label="Follow up" onClick={() => actions.onPrompt(index, "follow")}>
            <MessageSquarePlus size={14} aria-hidden="true" /><span>Follow up</span>
          </button>
          <button type="button" aria-label="Helpful" aria-pressed={feedback.rating === "up"} onClick={() => rate("up")}><ThumbsUp size={14} /></button>
          <button type="button" aria-label="Not helpful" aria-pressed={feedback.rating === "down"} onClick={() => rate("down")}><ThumbsDown size={14} /></button>
          <button type="button" aria-label="Review" aria-haspopup="dialog" data-note={Boolean(feedback.note?.trim())} onClick={() => setReview(true)}>
            <MessageSquareText size={14} aria-hidden="true" /><span>Review</span>
          </button>
          <button type="button" aria-label="Restore" title="Restore the original prompt for editing" onClick={restore}>
            <Undo2 size={14} aria-hidden="true" /><span>Restore</span>
          </button>
        </div>
        {reader.failed === index && <p role="status" className="draft-error">Read aloud is unavailable on this device.</p>}
        {review && <DraftReview question={question} reply={reply} note={feedback.note ?? ""}
          onNote={(note) => actions.onFeedback(index, { ...feedback, note })} onClose={() => setReview(false)} />}
      </div>}
    </div>
  </div>;
}
