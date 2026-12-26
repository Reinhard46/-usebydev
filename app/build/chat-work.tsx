"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { duration, elapsed, type BuildTiming } from "./build-time";
import type { Mode } from "./ai";
import "./conversation.css";

export type ConversationWork = BuildTiming & {
  mode: Mode;
  prompt?: string;
  saving?: boolean;
  stage?: import("../api/build/progress").Stage;
  size?: number;
};

const labels: Record<Mode, string> = {
  ask: "Preparing an answer",
  chat: "Working on your message",
  plan: "Updating your plan",
  project: "Working on your request",
  build: "Building your project",
};

export function Brand({ active = false }: { active?: boolean }) {
  return <span className="talk-mark" data-working={active} aria-hidden="true">
    <Image src="/favicon.svg" alt="" width={21} height={21} unoptimized />
  </span>;
}

export function BuildTimer({ timing }: { timing: BuildTiming }) {
  const { startedAt, elapsedMs } = timing;
  const [, tick] = useState(0);
  useEffect(() => {
    if (elapsedMs !== undefined) return;
    // Align updates with this request, even after a background tab throttles timers.
    let timer: number;
    function schedule() {
      timer = window.setTimeout(() => {
        tick(value => value + 1);
        schedule();
      }, 1000 - elapsed({ startedAt }) % 1000);
    }
    function resume() {
      window.clearTimeout(timer);
      tick(value => value + 1);
      schedule();
    }
    schedule();
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [startedAt, elapsedMs]);
  const value = duration(elapsed(timing));
  return <span className="talk-time" role="timer" aria-live="off" aria-label={`Elapsed time ${value}`}>{value}</span>;
}

export function WorkSteps({ activity }: { activity: ConversationWork }) {
  if (activity.elapsedMs !== undefined) return null;
  const writing = activity.mode === "ask" || activity.mode === "chat" ? "Writing a reply"
    : activity.mode === "plan" ? "Preparing your plan" : activity.mode === "build" ? "Building the first preview" : "Preparing changes";
  const at = activity.saving ? 3 : activity.stage === "checking" ? 2 : activity.stage ? 1 : 0;
  const labels = ["Submit request", writing, "Check response", "Save changes"];
  return <span className="build-events" aria-label="Build progress">
    {labels.slice(0,at+1).map((name,i) => <span key={i} data-done={i<at}>
      <span aria-hidden="true">{i<at ? "✓" : ""}</span>
      {i===0 && at>0 ? "Request accepted" : i===1 && at>1 ? "Response received" : i===2 && at>2 ? "Files checked" : name}
      {i===1 && at===1 && !!activity.size && <small>{activity.size.toLocaleString()} characters received</small>}
    </span>)}
  </span>;
}

export function ChatWork({ activity }: { activity: ConversationWork }) {
  const active = activity.elapsedMs === undefined;
  const [delayed, setDelayed] = useState<number>();
  const { startedAt, mode, saving } = activity;
  useEffect(() => {
    if (!active || mode !== "project" || saving) return;
    const timer = window.setTimeout(() => setDelayed(startedAt), Math.max(0, 10_000 - elapsed({ startedAt })));
    return () => window.clearTimeout(timer);
  }, [active, mode, saving, startedAt]);
  const waiting = mode === "project" && delayed === startedAt;
  const label = active ? (activity.saving ? "Preparing your preview" : waiting ? "Waiting for AI response…" : labels[activity.mode]) : "Build paused";
  return <span className="chat-work" data-running={active}>
    <Brand active={active} />
    <span className="talk-shine" role="status">{label}</span>
    <BuildTimer timing={activity} />
  </span>;
}

export function SavedDuration({ ms }: { ms: number }) {
  if (!Number.isFinite(ms) || ms < 0) return null;
  return <span className="talk-duration">Built in {ms < 1000 ? "under a second" : duration(ms)}</span>;
}

// Only reveal the server-validated reply. Never render raw model HTML, partial JSON, or code as markup.
export function ChatText({ text, reveal }: { text: string; reveal?: boolean }) {
  let offset = 0;
  function words(value: string) {
    if (!reveal) return value;
    return value.match(/\S+\s*|\s+/g)?.map((part,i) =>
      <span className="talk-word" key={i} style={{ animationDelay: Math.min(1050, 19 * offset++) + "ms" }}>{part}</span>);
  }
  return <div className="talk-text">{text.split(/\n{2,}/).map((block, index) =>
    <p key={index}>{block.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g).map((part, i) =>
      i % 2 === 0 ? words(part) : part.startsWith("**")
        ? <strong key={i}>{words(part.slice(2, -2))}</strong>
        : <code key={i}>{words(part.slice(1, -1))}</code>
    )}</p>
  )}</div>;
}
