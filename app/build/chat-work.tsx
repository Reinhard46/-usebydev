"use client";

import { replyBlocks } from "./reply-blocks";
import { Check, ChevronDown, ChevronRight } from "lucide-react";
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

export function ActivityLink({ open }: { open: () => void }) {
  return <button type="button" className="progress-link" onClick={open}>
    View activity <ChevronRight size={14} aria-hidden="true" />
  </button>;
}

export function WorkSteps({ activity, collapsible = false, onActivity }: {
  activity: ConversationWork; collapsible?: boolean; onActivity?: () => void;
}) {
  if (activity.elapsedMs !== undefined) return null;
  const writing = activity.mode === "ask" || activity.mode === "chat" ? "Writing a reply"
    : activity.mode === "plan" ? "Preparing your plan" : activity.mode === "build" ? "Building the first preview" : "Preparing changes";
  const at = activity.saving ? 3 : activity.stage === "checking" ? 2 : activity.stage ? 1 : 0;
  const labels = ["Submit request", writing, "Check response", "Save changes"];
  const total = activity.mode === "build" || activity.mode === "project" ? 4 : 3;
  if (collapsible && total === 4) {
    const first = activity.mode === "build";
    const events = [
      ["Sending your request", "Request accepted"],
      [first ? "Generating the website" : "Preparing the update", "Response received"],
      ["Checking the response", "Response checked"],
      ["Saving project files", ""],
    ];
    return <div className="live-build">
      <div className="talk-answer">
        <Brand />
        <div className="talk-body">
          <p>{first ? "I’ll build the first version and check how it fits on mobile and desktop."
            : "I’ll keep your current preview open while I work on this."}</p>
          {at === 0 ? <div className="project-progress"><ChatWork activity={activity} inline /></div> :
          <details className="project-progress" open>
            <summary>
              <ChatWork activity={activity} inline />
              <ChevronDown size={15} aria-hidden="true" />
            </summary>
            <ol className="build-timeline" aria-label="Build progress">
              {events.slice(0, at + 1).map(([active, done], index) =>
                <li key={index} aria-current={index === at ? "step" : undefined}>
                  <span className="step-icon" aria-hidden="true">{index < at && <Check size={12} />}</span>
                  {index === at ? active : done}
                </li>)}
            </ol>
          </details>}
          {onActivity && <ActivityLink open={onActivity} />}
        </div>
      </div>
    </div>;
  }
  const steps = <span className="build-events" aria-label="Build progress">
    {!collapsible && activity.mode !== "project" && <small>Step {Math.min(at + 1, total)} of {total}</small>}
    {labels.slice(0, collapsible ? total : at + 1).map((name,i) => <span key={i} data-done={i > at ? "waiting" : i < at}
      aria-current={i === at ? "step" : undefined}>
      <span aria-hidden="true">{i<at ? "✓" : ""}</span>
      {i===0 && at>0 ? "Request accepted" : i===1 && at>1 ? "Response received" : i===2 && at>2 ? "Response checked" : name}
      {!collapsible && i===1 && at===1 && !!activity.size && <small>{activity.size.toLocaleString()} characters received</small>}
    </span>)}
  </span>;
  if (!collapsible) return steps;
  return <details className="project-progress" open>
    <summary>
      <ChatWork activity={activity} />
      <span className="project-progress-count">{at} of {total} done <ChevronDown size={15} aria-hidden="true" /></span>
    </summary>
    {steps}
  </details>;
}

export function ChatWork({ activity, inline }: { activity: ConversationWork; inline?: boolean }) {
  const active = activity.elapsedMs === undefined;
  const [delayed, setDelayed] = useState<number>();
  const { startedAt, mode, saving } = activity;
  useEffect(() => {
    if (!active || saving || activity.stage === "checking") return;
    const timer = window.setTimeout(() => setDelayed(startedAt), Math.max(0, 20_000 - elapsed({ startedAt })));
    return () => window.clearTimeout(timer);
  }, [active, mode, saving, startedAt, activity.stage]);
  const label = !active ? "Stopped" : saving ? "Saving changes…"
    : activity.stage === "checking" ? "Checking the response…"
    : activity.stage === "writing" ? mode === "build" ? "Writing your website…" :
      mode === "project" ? "Receiving your update…" : "Receiving the response…"
    : delayed === startedAt ? "Still waiting for the AI…"
    : activity.stage === "accepted" ? mode === "build" ? "Building your project…" : "Working on your request…" : labels[mode];
  return <span className="chat-work" data-running={active}>
    {inline ? <span className="step-icon" aria-hidden="true" /> : <Brand active={active} />}
    <span className="talk-shine" role="status">{label}</span>
    <BuildTimer timing={activity} />
  </span>;
}

export function SavedDuration({ ms }: { ms: number }) {
  if (!Number.isFinite(ms) || ms < 0) return null;
  return <span className="talk-duration">Built in {ms < 1000 ? "under a second" : duration(ms)}</span>;
}

// Only reveal the server-validated reply. Never render raw model HTML, partial JSON, or code as markup.
export function ChatText({ text, reveal, project }: { text: string; reveal?: boolean; project?: boolean }) {
  let offset = 0;
  function words(value: string) {
    if (!reveal) return value;
    return value.match(/\S+\s*|\s+/g)?.map((part,i) =>
      <span className="talk-word" key={i} style={{ animationDelay: Math.min(1050, 19 * offset++) + "ms" }}>{part}</span>);
  }
  function prose(value: string) {
    if (!project || !/[⚛🖥]/u.test(value)) return words(value);
    // Keep an explicit platform symbol together with its label.
    return value.split(/(⚛️? +native app\b|🖥️? +web\b)/iu).map((part, i) => {
      if (i % 2 === 0) return words(part);
      const native = part.startsWith("⚛");
      return <span key={i} className="talk-platform">
        {native ? <svg viewBox="0 0 26 26" aria-hidden="true" fill="none" stroke="currentColor" className="sidebar-project-react">
          {[0, 60, 120].map(angle => <ellipse key={angle} cx="13" cy="13" rx="12" ry="4.6" transform={`rotate(${angle} 13 13)`} />)}
          <circle cx="13" cy="13" r="2" fill="currentColor" />
        </svg> : <svg viewBox="0 0 26 26" aria-hidden="true">
          <path d="M1 2h24v18H1zM11 20h4v3h4v2H7v-2h4z" fill="#101113" />
          <rect x="2" y="3" width="22" height="14" fill="#e72856" />
          <text x="13" y="13" textAnchor="middle" fontSize="8" fontWeight="800" fill="white">WEB</text>
        </svg>}
        {words(part.slice(part.indexOf(" ")))}
      </span>;
    });
  }

  function inline(block: string) {
    return block.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g).map((part, i) =>
      i % 2 === 0 ? prose(part) : part.startsWith("**")
        ? <strong key={i}>{words(part.slice(2, -2))}</strong>
        : <code key={i}>{words(part.slice(1, -1))}</code>);
  }

  if (!project) return <div className="talk-text">{text.split(/\n{2,}/).map((block, i) =>
    <p key={i}>{inline(block)}</p>)}</div>;

  return <div className="talk-text">{replyBlocks(text).map((block, i) => {
    switch (block.type) {
      case "heading": return <h3 key={i}>{inline(block.text)}</h3>;
      case "paragraph": return <p key={i}>{inline(block.text)}</p>;
      case "code": return <pre key={i}><code>{block.text}</code></pre>;
      case "steps":
      case "bullets": {
        const items = block.items.map((item, j) => <li key={j}>{inline(item)}</li>);
        return block.type === "steps" ? <ol key={i} start={block.start}>{items}</ol> : <ul key={i}>{items}</ul>;
      }
    }
  })}</div>;
}
