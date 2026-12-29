"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUp, Check, ChevronDown, Copy, Eye, Hammer, Pencil, TriangleAlert, ListChecks, LoaderCircle, MessageSquarePlus, RotateCcw, Sparkles } from "lucide-react";
import { ActivityLink, WorkSteps, Brand, ChatText, ChatWork, SavedDuration, type ConversationWork } from "./chat-work";
import { DraftMessage, CopyAction, useDraftReader, type DraftActions } from "./draft-message";
import { findBriefQuestions, getBriefType } from "./brief-checklist";
import { deploymentTargets, isDeploymentTarget } from "../settings/deployment/preferences";
import type { DeploymentTarget } from "../settings/deployment/preferences";
import { planDefaults, isStackPreferences } from "../settings/stacks/preferences";
import type { StackPreferences } from "../settings/stacks/preferences";
import { workspaceDateFormatter } from "../settings/workspace-region";
import { asksAboutProjectColors, asksAboutProjectIssue, projectColorIssue, projectIssueOptions, projectIssueQuestion } from "./project-smart-assistant";
import type { ProjectIssue } from "./project-smart-assistant";


type PlanSection = { title: string; items: string[]; ordered?: boolean };
export type DemoTurn = {
  changedFiles?: string[];
  originalReply?: string;
  buildMs?: number;
  question: string;
  brief: string;
  sections: PlanSection[];
  revision: number;
  createdAt?: string;
  deploymentTarget?: DeploymentTarget;
  stackPreferences?: StackPreferences;
};

export type ChatReply = {
  buildMs?: number;
  question: string;
  reply: string;
  createdAt: string;
  readyForPlan?: boolean;
  issue?: ProjectIssue["id"];
  previewSteps?: string[];
  previewChanged?: boolean;
  generatedSite?: boolean;
  changedFiles?: string[];
  beforeId?: string;
  fileVersion?: string;
  undone?: boolean;
  aiAnswer?: boolean;
};
export type ChatTurn = DemoTurn | ChatReply;

export function isPlanTurn(turn: ChatTurn): turn is DemoTurn {
  return !("reply" in turn);
}

const reviewChecks = [
  "Retrying a failed action preserves the user's input and avoids duplicate records.",
  "A user can recover from a missing connection without losing their progress.",
  "The first screen explains what the user can do and how to get started.",
];

export function makeDemoTurn(question: string, brief: string, platforms: string[], quick: boolean, {
  revision = 0, notes = [], skillInstructions = [], deploymentTarget, stackPreferences,
}: { revision?: number; notes?: readonly string[]; skillInstructions?: readonly string[]; deploymentTarget?: DeploymentTarget; stackPreferences?: StackPreferences } = {}): DemoTurn {
  const type = getBriefType(brief);
  const planningContext = [brief, ...notes].join("\n");
  const booking = type === "booking";
  const vehicles = type === "vehicles";
  const bookingDashboard = booking && /\bdashboard\b/i.test(planningContext);
  const bookingReminders = booking && /\breminders?\b/i.test(planningContext);
  const shop = type === "shop";
  const sections: PlanSection[] = [
    { title: "First version", items: [
      "Start with one task people can complete from start to finish.",
      booking ? "Let customers choose a service, see available times, and confirm an appointment."
        : vehicles ? "Let visitors browse available cars, compare details, and open an enquiry."
        : shop ? "Let shoppers browse products, open a detail page, and review their basket."
        : "Define the starting screen, the main action, and the result a user should see.",
      ...(bookingDashboard ? ["Give the owner a private dashboard to view, reschedule, and cancel appointments."] : []),
    ] },
    { title: "Build order", ordered: true, items: [
      "Sketch the main screens and connect them into a complete journey.",
      booking ? "Check availability again before confirming the booking."
        : vehicles ? "Build the vehicle collection and connect verified listings when an inventory source is available."
        : shop ? "Validate product availability and totals before checkout." : "Implement the main action and connect the required data.",
      ...(bookingDashboard ? ["Add owner sign-in and connect the dashboard to the booking data."] : []),
      ...(bookingReminders ? ["Schedule reminders after confirmation and update them when an appointment changes."] : []),
      "Add loading, empty, and error states. Test the successful journey and common failures.",
    ] },
  ];
  if (!quick || revision > 0) {
    sections.splice(1, 0, { title: "Data, integrations & security", items: [
      booking ? "Store appointments in a shared service that prevents overlapping reservations."
        : vehicles ? "Connect an inventory source and a verified contact before accepting enquiries."
        : shop ? "Keep products, prices, and orders in a trusted backend. Use a payment provider if checkout takes payments."
        : "Define what should be stored, who can access it, and whether it needs to sync across devices.",
      ...(bookingReminders ? ["Connect a notification provider and track delivery so the dashboard can report reminder failures."] : []),
      "Check permissions on the server for private actions and keep service credentials out of the app.",
    ] });
    sections.push({ title: "Acceptance checks", items: [
      "A new user can complete the main task and understand the result.",
      "Keyboard navigation, field labels, and error messages work on the selected platforms.",
      ...(booking ? ["Two customers competing for one time slot cannot both confirm a booking."] : []),
      ...(bookingDashboard ? ["Only the signed-in owner can view or change appointments from the dashboard."] : []),
      ...(bookingReminders ? ["Rescheduling updates the reminder and cancellation stops it from being sent."] : []),
      ...(revision > 0 ? [reviewChecks[(revision - 1) % reviewChecks.length]] : []),
    ] });
  }
  const firstVersion = sections[0];
  if (platforms.length) firstVersion.items.push(`Target platforms: ${platforms.join(", ")}.`);
  const website = platforms.includes("Website");
  if (!website || !isDeploymentTarget(deploymentTarget)) deploymentTarget = undefined;
  if (website) {
    const target = deploymentTarget ? `Preferred target: ${deploymentTargets[deploymentTarget]}.`
      : "No target applied. Check your deployment settings and choose a target.";
    sections.push({ title: "Deployment", items: [target] });
  }
  const buildDefaults = planDefaults(stackPreferences, planningContext, platforms);
  if (buildDefaults.length) sections.push({ title: "Build & quality", items: buildDefaults });
  const questions = [
    ...(bookingReminders && !/\b(hours?|days?) (before|in advance)\b/i.test(planningContext) ? ["How far in advance should the reminder go out?"] : []),
    ...(booking && !/\b(cancel|reschedul)\w*\b/i.test(planningContext) ? ["Should customers be able to reschedule or cancel online?"] : []),
    ...findBriefQuestions(planningContext),
  ].slice(0, 2);
  if (notes.length) sections.push({ title: "Project notes to follow", items: [...notes] });
  if (skillInstructions.length) sections.push({ title: "Project skills", items: [...skillInstructions] });
  if (questions.length) sections.push({ title: "Questions to confirm", items: questions });
  return { question, brief, sections, revision, createdAt: new Date().toISOString(), deploymentTarget, stackPreferences: isStackPreferences(stackPreferences) ? stackPreferences : undefined };
}

function visibleSections(turn: DemoTurn, showChecks: boolean) {
  return turn.sections.filter(({ title }) => showChecks || title !== "Acceptance checks").map(section =>
    section.title === "Deployment" && section.items.includes("Preferred target: undefined.")
      ? { ...section, items: ["Target unavailable. Check your deployment settings."] } : section
  );
}

export function formatPlan(turn: DemoTurn, showChecks = true) {
  return visibleSections(turn, showChecks).map(({ title, items, ordered }) => [
    title,
    ...items.map((item, index) => `${ordered ? `${index + 1}.` : "-"} ${item}`),
  ].join("\n")).join("\n\n");
}

export function DemoPlanSections({ turn, showChecks = true }: { turn: ChatTurn; showChecks?: boolean }) {
  if (!isPlanTurn(turn)) return <p className="demo-chat-reply">{turn.reply}</p>;
  return visibleSections(turn, showChecks).map(({ title, items, ordered }) => {
    const List = ordered ? "ol" : "ul";
    return <section key={title} className="demo-chat-section"><h3>{title}</h3><List>{items.map((item) => <li key={item}>{item}</li>)}</List></section>;
  });
}

function MessageTime({ createdAt, formatter }: { createdAt?: string; formatter: Pick<Intl.DateTimeFormat, "format"> }) {
  if (!createdAt) return null;
  const date = new Date(createdAt);
  if (!Number.isFinite(date.getTime())) return null;
  return <time className="demo-chat-turn-time" dateTime={createdAt}>{formatter.format(date)}</time>;
}

function PreviewReviewCard({ turn, onShowPreview }: { turn: ChatReply; onShowPreview?: () => void }) {
  const hasSteps = Boolean(turn.previewSteps?.length);
  const state = turn.previewChanged ? "updated" : "reviewed";
  return <div className="project-preview-review-card" data-state={state}>
    <div className="project-preview-review-heading">
      <span className="project-preview-review-icon" aria-hidden="true">
        {turn.previewChanged ? <Check size={17} /> : <Eye size={17} />}
      </span>
      <div>
        <strong>{turn.previewChanged ? "Preview updated" : "Preview review"}</strong>
        <p className="demo-chat-reply">{turn.reply}</p>
      </div>
    </div>
    {(hasSteps || onShowPreview) && <div className="project-preview-review-footer">
      {hasSteps && <details className="project-preview-review-steps">
        <summary><ListChecks size={15} aria-hidden="true" />Review steps<ChevronDown size={14} aria-hidden="true" /></summary>
        <ul>{turn.previewSteps?.map((step) => <li key={step}><Check size={13} aria-hidden="true" />{step}</li>)}</ul>
      </details>}
      {onShowPreview && <button type="button" className="project-preview-review-link" onClick={onShowPreview}>
        View preview<ArrowRight size={15} aria-hidden="true" />
      </button>}
    </div>}
  </div>;
}

function ConversationPlan({ turn, showChecks, reveal, project }: { turn: DemoTurn; showChecks: boolean; reveal: boolean; project?: boolean }) {
  const [intro, order] = turn.sections;
  if (turn.sections.length !== 2 || intro?.title !== "First version" || intro.items.length !== 1 || order?.title !== "Build order") {
    return <DemoPlanSections turn={turn} showChecks={showChecks} />;
  }
  return <>
    <ChatText project={project} text={intro.items[0]} reveal={reveal} />
    <details className="talk-details" open={turn.buildMs === undefined}>
      <summary>{turn.buildMs === undefined ? "Build order" : "View changes"}</summary>
      <ol>{order.items.map((step,i) => <li key={i}>{step}</li>)}</ol>
      {turn.buildMs !== undefined && Array.isArray(turn.changedFiles) && turn.changedFiles.length > 0 &&
        <p className="ub-changes">Created {turn.changedFiles.filter(name => typeof name === "string").join(", ")}</p>}
    </details>
  </>;
}

export default function DemoChat({ review, onActivity, onEditPlan, failedRequest, turns, activity, awaiting, retry, pausedReason, canCreate, onImprove, onApply, onBuild, onFollowUp, onIssueAnswer, readingTurn, assistantDraft, previewReview, onShowPreview, draft, inProject, autoScroll = true, showChecks = true, showTimestamps = false }: {
  turns: ChatTurn[];
  activity?: ConversationWork;
  retry?: () => void;
  failedRequest?: { reason: string; prompt: string; retained: boolean; retry: () => void; edit: () => void };
  onEditPlan?: (text: string) => void;
  pausedReason?: string;
  awaiting?: boolean;
  canCreate: boolean;
  onImprove: (turn: DemoTurn) => void;
  onApply: (text: string) => void;
  onBuild: (turn: DemoTurn) => void;
  onFollowUp?: () => void;
  onIssueAnswer?: (issue: ProjectIssue) => void;
  readingTurn?: ChatReply;
  assistantDraft?: { turn: ChatReply; onDraft: () => void };
  previewReview?: ChatReply;
  review?: React.ReactNode;
  onActivity?: () => void;
  onShowPreview?: () => void;
  draft?: DraftActions;
  inProject?: boolean;
  autoScroll?: boolean;
  showChecks?: boolean;
  showTimestamps?: boolean;
}) {
  // Fold only identical replies already present on restore. Original indices
  // keep feedback attached, and any deliberate repeat sent now stays visible.
  const [earlier] = useState(() => {
    const first = turns[0];
    if (!draft || draft.replyStage || !first || isPlanTurn(first)) return 0;
    let count = 0;
    for (const turn of turns.slice(1)) {
      if (isPlanTurn(turn) || turn.question !== first.question || turn.reply !== first.reply) break;
      count++;
    }
    return count;
  });
  const [expanded, setExpanded] = useState(false);
  const reader = useDraftReader();
  const [copyStatus, setCopyStatus] = useState("");
  const thread = useRef<HTMLDivElement>(null);
  const [existing] = useState(() => new Set(turns.map(t => t.createdAt)));
  const visibleTurns = previewReview ? [...turns, previewReview] : turns;
  const latest = visibleTurns.at(-1);
  const lastDraft = turns.findLast(turn => isPlanTurn(turn) || turn.generatedSite);
  const latestPlan = lastDraft && isPlanTurn(lastDraft) && lastDraft.buildMs === undefined ? lastDraft : undefined;
  const pendingQuestion = activity?.prompt && (activity.mode !== "build" || inProject && !awaiting) ? activity.prompt : undefined;
  const lastSite = turns.findLast(turn => turn.buildMs !== undefined || (!isPlanTurn(turn) && turn.generatedSite));
  const followNew = useRef(true);
  const [awayFromEnd, setAwayFromEnd] = useState(false);
  useLayoutEffect(() => {
    const log = thread.current;
    if (!log) return;
    const stopFollowing = () => { followNew.current = false; };
    log.addEventListener("chat-search-jump", stopFollowing);
    return () => log.removeEventListener("chat-search-jump", stopFollowing);
  }, [!!latest]);
  const prior = useRef<{ busy: boolean; last?: ChatTurn }>({ busy: false });
  const waiting = draft?.replyStage === "waiting";
  const turnTime = showTimestamps ? workspaceDateFormatter({ hour: draft ? "2-digit" : "numeric", minute: "2-digit" }) : undefined;
  useLayoutEffect(() => {
    if (!autoScroll && !inProject) return;
    const log = thread.current;
    if (!log) return;
    const previous = prior.current;
    prior.current = { busy: !!activity, last: latest };
    if (!previous.busy && (activity || previous.last !== latest)) followNew.current = true;
    let lastTop = log.scrollTop;
    const updateJump = () => {
      if (inProject) setAwayFromEnd(log.scrollHeight - log.clientHeight - log.scrollTop > 48);
    };
    const follow = () => {
      if (autoScroll && followNew.current) {
        log.scrollTop = log.scrollHeight;
        lastTop = log.scrollTop;
      }
      updateJump();
    };
    const onScroll = () => {
      if (log.scrollHeight - log.clientHeight - log.scrollTop < 5) followNew.current = true;
      else if (log.scrollTop < lastTop) followNew.current = false;
      lastTop = log.scrollTop;
      updateJump();
    };
    follow();
    const observer = new ResizeObserver(follow);
    observer.observe(log);
    if (log.lastElementChild) observer.observe(log.lastElementChild);
    log.addEventListener("scroll", onScroll);
    return () => {
      observer.disconnect();
      log.removeEventListener("scroll", onScroll);
    };
  }, [autoScroll, inProject, !!activity, !!failedRequest, !!retry, latest, waiting]);
  const running = activity && activity.elapsedMs === undefined;
  const planActions = latestPlan && (!inProject || (!running && !retry && !failedRequest && (latest === latestPlan || awaiting))) && (!awaiting || !activity || activity.elapsedMs !== undefined) && !(waiting && latest === latestPlan) && (<>
    {inProject ? <div className="project-chat-actions">
      <button type="button" disabled={!canCreate} onClick={() => onBuild(latestPlan)}>
        <Hammer size={15} aria-hidden="true" />Build this plan
      </button>
      <button type="button" disabled={!canCreate} onClick={() => {
        const text = formatPlan(latestPlan);
        (onEditPlan ?? onApply)(text.length <= 4000 ? text : latestPlan.brief);
      }}><Pencil size={14} aria-hidden="true" />Edit plan</button>
    </div> : <div className="demo-chat-actions">
      <button type="button" className="secondary" disabled={!canCreate} onClick={() => { setCopyStatus(""); onImprove(latestPlan); }}><RotateCcw size={15} aria-hidden="true" />Improve again</button>
      <button type="button" className="secondary" onClick={() => onApply(formatPlan(latestPlan))}><Check size={15} aria-hidden="true" />Use in input</button>
      <button type="button" className="secondary demo-chat-primary" disabled={!canCreate} title="Open the project workspace with this plan" onClick={() => onBuild(latestPlan)}><ArrowUp size={16} aria-hidden="true" />Build with this</button>
    </div>}
    {inProject && <div className="demo-chat-utilities">
      <button type="button" disabled={!canCreate} onClick={() => { setCopyStatus(""); onImprove(latestPlan); }}>
        <RotateCcw size={14} aria-hidden="true" />Improve again
      </button>
      <button type="button" onClick={async () => {
        try {
          await navigator.clipboard.writeText(formatPlan(latestPlan));
          setCopyStatus("Plan copied.");
        } catch {
          setCopyStatus("Copy is unavailable. Choose Edit plan to select the text.");
        }
      }}><Copy size={14} aria-hidden="true" />Copy</button>
      <button type="button" onClick={onFollowUp}><MessageSquarePlus size={14} aria-hidden="true" />Follow up</button>
      <span role="status">{copyStatus}</span>
    </div>}
  </>);
  return (
    <section id="demo-chat" className={draft ? "demo-chat build-draft" : "demo-chat"} data-reply-stage={draft?.replyStage} aria-labelledby="demo-chat-title">
      <h2 id="demo-chat-title" className="sr-only">{inProject ? "Project chat" : "Build draft"}</h2>
      {latest || activity || failedRequest || retry ? <>
        {earlier > 0 && <button className="draft-earlier" type="button" aria-expanded={expanded} onClick={() => {
          setExpanded(!expanded);
          if (!expanded && thread.current) thread.current.scrollTop = 0;
        }}>
          <ChevronDown size={14} aria-hidden="true" />
          {expanded ? "Hide" : "Show"} {earlier} earlier {earlier === 1 ? "message" : "messages"}
        </button>}
        <div ref={thread} className="demo-chat-thread" role="log" aria-label="Conversation" tabIndex={0}>
          {visibleTurns.map((turn, index) => {
          if (!expanded && index < earlier) return null;
          const reveal = (!!turn.createdAt && !existing.has(turn.createdAt)) || (turn === latest && draft?.replyStage === "revealing");
          const initialBrief = awaiting && isPlanTurn(turn) && turn.sections.length === 1 && turn.sections[0].title === "Project brief";
          return draft ? <article key={index}>
            <DraftMessage index={index} actions={draft} reader={reader} question={turn.question}
              pending={waiting && turn === latest ? (isPlanTurn(turn) ? "Preparing your plan" : "Replying") : undefined}
              reply={isPlanTurn(turn) ? formatPlan(turn, showChecks) : turn.reply}
              time={turnTime && <MessageTime createdAt={turn.createdAt} formatter={turnTime} />}>
              {isPlanTurn(turn) ? <ConversationPlan key={turn.createdAt} turn={turn} showChecks={showChecks} reveal={reveal} /> :
              <ChatText key={turn.createdAt} text={turn.reply} reveal={reveal} />}
          </DraftMessage>
            {turn === latestPlan && turn !== latest && planActions}
          </article> : <article key={index} data-chat-turn={index} tabIndex={-1}>
            <p className="demo-chat-question">{turn.question}</p>
            {turnTime && <MessageTime createdAt={turn.createdAt} formatter={turnTime} />}
            {!initialBrief && <div className="talk-answer">
            <Brand />
            <div className="talk-body">
            {isPlanTurn(turn) && typeof turn.originalReply === "string" && <ChatText project text={turn.originalReply} />}
            {turn.buildMs !== undefined && !(turn === lastSite && review && showChecks && !awaiting) && <SavedDuration ms={turn.buildMs} />}
            {turn === previewReview ? null : !isPlanTurn(turn) && turn.previewSteps && !turn.generatedSite ? (
              <PreviewReviewCard turn={turn}
                onShowPreview={turn === latest && turn.previewChanged ? onShowPreview : undefined} />
            ) : turn === readingTurn ? (
              <p className="project-assistant-reading" role="status"><LoaderCircle size={15} aria-hidden="true" />Reading your request…</p>
            ) : onIssueAnswer && turn === latest && !isPlanTurn(turn) && !turn.aiAnswer && asksAboutProjectIssue(turn.question) ? (
              <details className="project-issue-card" open>
                <summary><Sparkles size={16} aria-hidden="true" /><span>{projectIssueQuestion}</span><ChevronDown size={16} aria-hidden="true" /></summary>
                <div className="project-issue-options" role="group" aria-label="What went wrong?">
                  {projectIssueOptions.map((issue) => <button key={issue.id} type="button" disabled={!canCreate}
                    onClick={() => onIssueAnswer(issue)}>{issue.label}</button>)}
                </div>
              </details>
            ) : turn === assistantDraft?.turn ? (
              <div className="project-assistant-draft">
                <p>I can turn this request into a build plan.</p>
                <button className="secondary" type="button" disabled={!canCreate} onClick={assistantDraft.onDraft}>Draft build plan</button>
              </div>
            ) : turn === latest && !isPlanTurn(turn) && turn.readyForPlan && asksAboutProjectColors(turn.question) ? (
              <p className="demo-chat-reply">{projectColorIssue.followUp}</p>
            ) : isPlanTurn(turn)
              ? <ConversationPlan project key={turn.createdAt} turn={turn} showChecks={showChecks} reveal={reveal} />
              : <ChatText project key={turn.createdAt} text={turn.reply} reveal={reveal} />}
            {!isPlanTurn(turn) && turn.generatedSite && !turn.undone && (turn !== lastSite || !review || !turn.beforeId) && Array.isArray(turn.changedFiles) && turn.changedFiles.length>0 &&
                  <p className="ub-changes">Updated {turn.changedFiles.filter(name => typeof name === "string").join(", ")}</p>}
                {!isPlanTurn(turn) && turn.generatedSite && !turn.undone && !!turn.previewSteps?.length &&
              <details className="talk-details"><summary>What changed</summary>
                <ul>{turn.previewSteps.map((step,i) => <li key={i}>{step}</li>)}</ul>
              </details>}
              {!isPlanTurn(turn) && turn.undone && <p className="ub-changes">Edit undone. The previous version is back in the preview.</p>}
              {turn === lastSite && !awaiting && review}
              {turn === lastSite && !awaiting && onActivity && !running && <ActivityLink open={onActivity} />}
            {turn === lastSite && onShowPreview && !awaiting &&
              <button type="button" className="talk-preview" onClick={onShowPreview}>Open preview</button>}
            {inProject && !isPlanTurn(turn) && turn !== readingTurn && <div className="chat-shortcuts">
              <CopyAction text={turn.reply} />
              <button type="button" aria-label="Reuse request" title="Add this request to the input" onClick={() => onApply(turn.question)}>
                <RotateCcw size={13} aria-hidden="true" />Reuse
              </button>
            </div>}
            {inProject && turn === latestPlan && planActions}
            </div>
          </div>}
            {!inProject && turn === latestPlan && turn !== latest && planActions}
          </article>;
        })}
        {activity && (!inProject || running) && <article className="talk-pending">
          {pendingQuestion && <p className="demo-chat-question">{pendingQuestion}</p>}
          {showChecks && inProject ? <WorkSteps activity={activity} collapsible onActivity={onActivity} /> : <>
            <ChatWork activity={activity} />
            {showChecks && <WorkSteps activity={activity} />}
          </>}
        </article>}
        {(failedRequest || retry) && <article className="project-request-failure">
          {failedRequest && <p className="demo-chat-question">{failedRequest.prompt}</p>}
          <div className="talk-answer">
            <TriangleAlert size={20} aria-hidden="true" />
            <div className="talk-body">
              <p role="alert">{failedRequest?.reason || pausedReason || "Your plan is saved. Retry to continue this build."}</p>
              {failedRequest?.retained && <p>Your last preview is still available.</p>}
              <div className="project-chat-actions">
                <button type="button" disabled={!canCreate} onClick={() => failedRequest ? failedRequest.retry() : retry?.()}>
                  <RotateCcw size={14} aria-hidden="true" />Retry
                </button>
                {(failedRequest || (latestPlan && onEditPlan)) && <button type="button" disabled={!canCreate}
                  onClick={() => failedRequest ? failedRequest.edit() : latestPlan && onEditPlan?.(latestPlan.brief)}>
                  <Pencil size={14} aria-hidden="true" />Edit request
                </button>}
              </div>
            </div>
          </div>
        </article>}
        </div>
        {inProject && awayFromEnd && <button className="chat-jump-latest" type="button" onClick={() => {
          const log = thread.current;
          if (!log) return;
          followNew.current = true;
          log.scrollTop = log.scrollHeight;
          log.focus({ preventScroll: true });
          setAwayFromEnd(false);
        }}><ArrowDown size={14} aria-hidden="true" />Jump to latest</button>}
        {!inProject && latest === latestPlan && planActions}
      </> : <p className="demo-chat-empty">Describe an app or ask a question to get a starter plan.</p>}
    </section>
  );
}
