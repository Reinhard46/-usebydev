"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { Check, ChevronRight } from "lucide-react";
import { ContactForm, ContactInbox } from "./legal-contact";
import { useSettingsTarget } from "./use-settings-target";
import { useAccountAvailability } from "../auth/availability";
import { useAccountSession } from "../auth/client";
import type { Project } from "../build/project-data";
import AppSelect from "../ui/app-select";
import { supportMessageLimit, supportProjectIdLimit, supportProjectNameLimit, supportSubjectLimit, supportTicketIdPattern } from "./support-data";
import type { SupportInbox, SupportThread, SupportTicket, TeamSupportTicket } from "./support-data";
import { SettingsLink } from "./settings-navigation";
import { workspaceDateFormatter } from "./workspace-region";
import "./support-settings.css";

import { displayTime, readConversation } from "./support-data";
import { useSupportRequest, useSupportResource } from "./use-support";

type SelectedTicket = { id: string; asTeam: boolean };

function TicketList({ tickets, asTeam = false, selected, disabled, onOpen }: {
  tickets: (SupportTicket | TeamSupportTicket)[];
  asTeam?: boolean;
  selected?: SelectedTicket;
  disabled: boolean;
  onOpen: (selected: SelectedTicket, trigger: HTMLButtonElement) => void;
}) {
  const dates = workspaceDateFormatter({ dateStyle: "medium", timeStyle: "short" });
  return <ul className="support-ticket-list">
    {tickets.map((ticket) => <li key={ticket.id}>
      <button type="button" className="support-ticket" disabled={disabled}
        aria-pressed={selected?.id === ticket.id && selected.asTeam === asTeam}
        onClick={(event) => onOpen({ id: ticket.id, asTeam }, event.currentTarget)}>
        <span className="support-ticket-label">
          <strong>{ticket.subject}</strong>
          <small>{["requester" in ticket && ticket.requester, ticket.project?.name].filter(Boolean).join(" · ") || "General support"}</small>
        </span>
        <span className="support-ticket-meta">
          <span>{ticket.resolvedAt ? "Resolved" : ticket.waitingOn === "team" ? "Awaiting Support" : asTeam ? "Awaiting customer" : "Support replied"}</span>
          <time dateTime={ticket.updatedAt}>{displayTime(ticket.updatedAt, dates)}</time>
        </span>
        <ChevronRight size={17} aria-hidden="true" />
      </button>
    </li>)}
  </ul>;
}

type ReplyDraft = { text: string; requestId?: string };
type DeskProps = { initialSubject: string; projects?: Project[]; account?: string; checking: boolean; block: () => void };
const threadPath = (ticket: SelectedTicket) => "/" + ticket.id + "?team=" + Number(ticket.asTeam);
const ticketKey = (ticket: SelectedTicket) => (ticket.asTeam ? "team-" : "") + "ticket-" + ticket.id;

function TicketPages({ page, more, onPage }: { page: number; more?: boolean; onPage: (page: number) => void }) {
  if (!page && !more) return null;
  return <div className="support-pages">
    <button type="button" className="secondary" disabled={!page} onClick={() => onPage(page - 1)}>Previous</button>
    <span aria-live="polite">Page {page + 1}</span>
    <button type="button" className="secondary" disabled={!more} onClick={() => onPage(page + 1)}>Next</button>
  </div>;
}

function RecoveryHelp() {
  const availability = useAccountAvailability();
  return <p className="support-hint">
    <Link href="/forgot-password">Forgot your password?</Link>
    {availability && !availability.failed && !availability.mail && " Password reset emails are currently unavailable."}
  </p>;
}

function SupportDesk({ projects, account, checking, block, initialSubject }: DeskProps) {
  const signedIn = !!account;
  const request = useSupportRequest(account, block);
  const subjectId = useId();
  const projectFieldId = useId();
  const messageId = useId();
  const replyFieldId = useId();
  const [suggestion] = useState(initialSubject);
  const [subject, setSubject] = useState(suggestion);
  const [message, setMessage] = useState("");
  const [projectId, setProjectId] = useState("");
  const [selected, setSelected] = useState<SelectedTicket>();
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState(0);
  const [teamPage, setTeamPage] = useState(0);
  const [filter, setFilter] = useState("all");
  const [pending, setPending] = useState<"ticket" | "reply" | "status">();
  const busy = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [submitError, setSubmitError] = useState("");
  const [replyError, setReplyError] = useState("");
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState<{ key: string; text: string }>();
  const [duplicate, setDuplicate] = useState<SelectedTicket>();
  const [drafts, setDrafts] = useState<Record<string, ReplyDraft>>({});
  const ticketRequest = useRef<string | undefined>(undefined);
  const threadHeading = useRef<HTMLHeadingElement>(null);
  const ticketsHeading = useRef<HTMLHeadingElement>(null);
  const teamHeading = useRef<HTMLHeadingElement>(null);
  const threadTrigger = useRef<HTMLElement | null>(null);
  const replyField = useRef<HTMLTextAreaElement>(null);
  const selectedRef = useRef<SelectedTicket | undefined>(undefined);
  const inboxPath = "?page=" + page + "&teamPage=" + teamPage + "&filter=" + filter;
  const inbox = useSupportResource<SupportInbox>(request, signedIn ? inboxPath : undefined, revision);
  const thread = useSupportResource<SupportThread>(request, account && selected ? threadPath(selected) : undefined, revision, selected?.id);
  const conversation = thread.snapshot?.data;
  const threadId = conversation?.ticket.id;
  const teamTickets = inbox.snapshot?.data.teamTickets;
  const ownTickets = inbox.snapshot?.data.tickets ?? [];
  const dates = workspaceDateFormatter({ dateStyle: "medium", timeStyle: "short" });
  const syncTime = workspaceDateFormatter({ hour: "2-digit", minute: "2-digit" });
  const availableProjects = projects?.filter(p => p && typeof p.id === "string" && p.id.trim()
    && p.id.length <= supportProjectIdLimit && typeof p.name === "string" && p.name.trim()) ?? [];
  const related = availableProjects.find(p => p.id === projectId);
  const formEnabled = signedIn && !pending;
  const loading = checking || (signedIn && !inbox.snapshot && !inbox.error);
  const asTeam = conversation?.asTeam ?? !!selected?.asTeam;
  const key = selected ? ticketKey({ ...selected, asTeam }) : "";
  const reply = drafts[key]?.text ?? "";
  const signInPath = selected ? "/settings/support#ticket-" + selected.id : "/settings/support";
  const editedTicket = !!(message || (subject && subject !== suggestion));
  const dirty = !!(editedTicket || Object.values(drafts).some(draft => draft.text));
  const retry = () => setRevision(value => value + 1);

  useEffect(() => {
    if (!dirty) return;
    function leave(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [dirty]);

  function show(ticket?: SelectedTicket, trigger?: HTMLElement) {
    selectedRef.current = ticket;
    threadTrigger.current = trigger ?? null;
    setSelected(ticket);
    setReplyError("");
    setResult(undefined);
  }

  useEffect(() => {
    function sync() {
      const match = /^#(team-)?ticket-(.+)$/.exec(window.location.hash);
      show(match && supportTicketIdPattern.test(match[2]) ? { id: match[2], asTeam: !!match[1] } : undefined);
    }
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);

  useEffect(() => {
    if (selected && (threadId || !thread.snapshot && thread.error)) threadHeading.current?.focus();
  }, [threadId, selected, !thread.snapshot && thread.error]);

  function openTicket(ticket: SelectedTicket, trigger?: HTMLElement) {
    const hash = "#" + ticketKey(ticket);
    if (window.location.hash !== hash) window.history.pushState(null, "", hash);
    show(ticket, trigger);
    threadHeading.current?.focus();
  }

  function closeTicket() {
    window.history.pushState(null, "", window.location.pathname + window.location.search);
    const previous = threadTrigger.current;
    show();
    (previous?.isConnected ? previous : ticketsHeading.current)?.focus();
  }

  function changeDraft() {
    setSubmitError("");
    setNotice("");
  }

  function resetDraft() {
    ticketRequest.current = undefined;
    setDuplicate(undefined);
    setSubject("");
    setMessage("");
    setProjectId("");
    changeDraft();
  }

  function changeReply(text: string) {
    setDrafts(previous => ({ ...previous, [key]: { ...previous[key], text } }));
    setReplyError("");
    setResult(undefined);
  }

  function moveToReply(ticket: SelectedTicket) {
    const destination = ticketKey(ticket);
    setDrafts(previous => ({ ...previous, [destination]: { text: message } }));
    resetDraft();
    openTicket(ticket);
    setResult({ key: destination, text: "Review the edited message and send it as a reply." });
  }

  async function submitTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !formEnabled || !subject.trim() || !message.trim() || duplicate) return;
    busy.current = true;
    setPending("ticket");
    changeDraft();
    try {
      ticketRequest.current ??= crypto.randomUUID();
      const saved = readConversation(await request("/create", { body: {
        requestId: ticketRequest.current, subject, message,
        project: related ? { id: related.id, name: related.name.slice(0, supportProjectNameLimit) } : null,
      } }), ticketRequest.current);
      if (!mounted.current) return;
      const ticket = { id: saved.ticket.id, asTeam: false };
      if (saved.previousSubmission) {
        setDuplicate(ticket);
        setNotice("Your original ticket was received. These edits have not been sent.");
      } else {
        resetDraft();
        setNotice("Ticket submitted.");
      }
      setPage(0);
      openTicket(ticket);
      thread.replace(threadPath(ticket), saved);
      retry();
    } catch {
      setSubmitError("We couldn’t confirm submission. Retry to check this ticket without sending it twice.");
    } finally {
      setPending(undefined);
      busy.current = false;
    }
  }

  async function updateTicket(action: "reply" | "status") {
    if (busy.current || !selected || !conversation || !formEnabled || (action === "reply" && !reply.trim())) return;
    busy.current = true;
    setPending(action);
    setReplyError("");
    setResult(undefined);
    const target = selected;
    try {
      const requestId = drafts[key]?.requestId ?? crypto.randomUUID();
      if (action === "reply") setDrafts(prev => ({ ...prev, [key]: { text: reply, requestId } }));
      const body = action === "reply" ? { requestId, message: reply, asTeam } : { resolved: !conversation.ticket.resolvedAt, asTeam };
      const saved = readConversation(await request("/" + target.id + "/" + action, { body }), target.id);
      if (action === "reply") {
        setDrafts(prev => ({ ...prev, [key]: { text: saved.previousSubmission ? reply : "" } }));
      }
      if (selectedRef.current === target) {
        thread.replace(threadPath(target), saved);
        setResult({ key, text: action === "status" ? (saved.ticket.resolvedAt ? "Ticket resolved." : "Ticket reopened.")
          : saved.previousSubmission ? "Your previous reply arrived. Review your edits before sending a new reply." : "Reply sent." });
      }
    } catch (error) {
      if (selectedRef.current === target) setReplyError(error instanceof Error ? error.message : "Please try again.");
    } finally {
      busy.current = false;
      setPending(undefined);
      retry();
      if (mounted.current && selectedRef.current === target) window.requestAnimationFrame(() => {
        if (!mounted.current || selectedRef.current !== target) return;
        if (action === "reply") replyField.current?.focus();
        else threadHeading.current?.focus();
      });
    }
  }

  function submitReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void updateTicket("reply");
  }

  return <div className="support-settings" onFocusCapture={event => {
    const target = event.target;
    window.requestAnimationFrame(() => {
      if (document.activeElement !== target || !target.matches("button, input, textarea, summary, a, h2")) return;
      const rect = target.getBoundingClientRect();
      const mid = rect.left + rect.width / 2;
      if ([rect.top + 3, rect.bottom - 3].some(y => !target.contains(document.elementFromPoint(mid, y)))) {
        target.scrollIntoView({ block: "center", behavior: "instant" });
      }
    });
  }} data-page-reload-pending={loading || undefined}>
    {!signedIn && !checking && <ContactForm />}
    <section className="appearance-card support-card support-new-ticket" aria-labelledby="new-support-ticket">
      <h2 id="new-support-ticket">New ticket</h2>
      <p>Describe your issue with billing, builds, account access, or anything else.</p>
      {!signedIn && !checking && <RecoveryHelp />}
      <form className="support-form" aria-label="New ticket" noValidate onSubmit={(event) => void submitTicket(event)}>
        <div className="support-form-row">
          <div className="support-field">
            <label htmlFor={subjectId}>Subject</label><span aria-hidden="true">{subject.length}/{supportSubjectLimit}</span>
            <span className="support-sr-only" id={subjectId + "-limit"}>Up to {supportSubjectLimit} characters.</span>
            <input id={subjectId} aria-describedby={subjectId + "-limit"} value={subject} maxLength={supportSubjectLimit} required disabled={!formEnabled}
              placeholder="Brief summary of your issue" onChange={(event) => { changeDraft(); setSubject(event.target.value); }} />
          </div>
          <div className="support-field">
            <label htmlFor={projectFieldId}>Related project</label>
            <AppSelect id={projectFieldId} label="Related project" withinWorkspace value={related?.id ?? ""} disabled={!formEnabled || projects === undefined}
              onChange={(value) => { changeDraft(); setProjectId(value); }}
              options={[{ value: "", label: "None" }, ...availableProjects.map(({ id, name }) => ({ value: id, label: name + " · " + id.slice(0, 8) }))]} />
          </div>
        </div>
        <p className="support-hint">Projects on this browser can appear across accounts. Selecting a project shares its name and ID with Support.</p>
        <div className="support-field">
          <label htmlFor={messageId}>Message</label><span aria-hidden="true">{message.length}/{supportMessageLimit}</span>
          <span className="support-sr-only" id={messageId + "-limit"}>Up to {supportMessageLimit} characters.</span>
          <textarea id={messageId} aria-describedby={messageId + "-limit"} value={message} maxLength={supportMessageLimit} required disabled={!formEnabled}
            placeholder="Tell us what happened, what page you were on, what you expected, and what you need." rows={6}
            onChange={(event) => { changeDraft(); setMessage(event.target.value); }} />
        </div>
        <p className="support-hint">Keep passwords, verification codes and private keys out of tickets.</p>
        <span role="status" className="support-sr-only">
          {subject.length >= supportSubjectLimit - 20 && `Subject has ${supportSubjectLimit - subject.length} characters left.`}
          {message.length >= supportMessageLimit - 100 && `Message has ${supportMessageLimit - message.length} characters left.`}
        </span>
        <div className="support-form-footer">
          <p role="status" className="support-connection" data-connected={Boolean(inbox.snapshot && !inbox.error)}>
            {checking ? "Checking your sign-in…" : !signedIn ? "Sign in to submit a ticket."
          : inbox.error ? "Unable to refresh tickets." : inbox.snapshot
            ? "Last updated " + syncTime.format(inbox.snapshot.updatedAt) : "Connecting to Support…"}
          </p>
          {signedIn || checking ? <button type="submit" className="support-submit" disabled={!formEnabled || !!duplicate || !subject.trim() || !message.trim()}>
            {pending === "ticket" ? "Submitting…" : submitError ? "Retry submission" : "Submit ticket"}
          </button> : <Link className="support-submit" href={"/login?next=" + encodeURIComponent(signInPath)}>Sign in</Link>}
        </div>
        <div role="status" className="support-feedback">{notice && <><Check size={16} aria-hidden="true" />{notice}</>}</div>
        {submitError && <p role="alert" className="support-error">{submitError}</p>}
        {duplicate && <div className="support-pages">
          <button type="button" className="secondary" disabled={!!drafts[ticketKey(duplicate)]?.text} onClick={() => moveToReply(duplicate)}>Move edited message to reply</button>
          <button type="button" className="secondary" onClick={resetDraft}>Discard edits</button>
        </div>}
        {editedTicket && <p className="support-hint">Leaving Support clears unsent drafts.</p>}
      </form>
    </section>

    <section className="appearance-card support-card" aria-labelledby="your-support-tickets">
      <h2 id="your-support-tickets" ref={ticketsHeading} tabIndex={-1}>Your tickets</h2>
      <p>Your conversations with the Usebydev team.</p>
      {inbox.error && <div className="support-retry"><p role="alert">{inbox.error}</p>
        <button type="button" className="secondary" onClick={retry}>Retry loading tickets</button>
      </div>}
      {loading && <>
        <p className="support-sr-only" role="status">Loading tickets…</p>
        <ul className="support-skeleton-list" aria-hidden="true">
          {[0, 1, 2].map((item) => <li className="support-skeleton-row" key={item}><span /><span /></li>)}
        </ul>
      </>}
      {ownTickets.length > 0 ? <TicketList tickets={ownTickets} selected={selected} disabled={Boolean(pending)} onOpen={openTicket} />
        : inbox.snapshot && !inbox.error ? <p className="support-empty">{page ? "No more tickets." : "No tickets yet. Submit one above when you need help."}</p> : null}
        <TicketPages page={page} more={inbox.snapshot?.data.more} onPage={next => {
          setPage(next);
          ticketsHeading.current?.focus();
        }} />
      {!signedIn && !checking && <p className="support-empty">Sign in to view your tickets.</p>}
    </section>

    {inbox.hasTeamInbox && <section className="appearance-card support-card" aria-labelledby="support-team-inbox">
      <h2 id="support-team-inbox" ref={teamHeading} tabIndex={-1}>Team inbox</h2>
      <p>Review and reply to customer tickets.</p>
      {account && <ContactInbox key={account} account={account} />}
      <div className="support-filter">
        <AppSelect label="Filter team tickets" withinWorkspace value={filter}
          options={[{ value: "all", label: "All tickets" }, { value: "team", label: "Awaiting Support" },
            { value: "customer", label: "Awaiting customer" }, { value: "resolved", label: "Resolved" }]}
          onChange={value => { setFilter(value); setTeamPage(0); }} />
      </div>
      {teamTickets?.length ? <TicketList tickets={teamTickets} asTeam selected={selected} disabled={Boolean(pending)} onOpen={openTicket} />
        : teamTickets ? <p className="support-empty">No matching tickets.</p> : null}
      <TicketPages page={teamPage} more={inbox.snapshot?.data.teamMore} onPage={next => {
        setTeamPage(next);
        teamHeading.current?.focus();
      }} />
    </section>}

    {signedIn && selected && <section className="appearance-card support-card support-thread" aria-labelledby="support-thread-heading">
      <div className="support-thread-heading">
        <h2 id="support-thread-heading" ref={threadHeading} tabIndex={-1}>{conversation?.ticket.subject ?? "Ticket conversation"}</h2>
        <div className="support-pages">
          {conversation && <button type="button" className="secondary" disabled={!!pending} onClick={() => void updateTicket("status")}>
            {conversation.ticket.resolvedAt ? "Reopen ticket" : "Resolve ticket"}
          </button>}
          <button type="button" className="secondary" disabled={!!pending} onClick={closeTicket}>Hide conversation</button>
        </div>
      </div>
      {thread.error && <div className="support-retry"><p role="alert">{thread.error}</p>
        <button type="button" className="secondary" onClick={retry}>Retry loading conversation</button>
      </div>}
      {conversation ? <>
        {conversation.ticket.project && <p className="support-related">Related project · {conversation.ticket.project.name}</p>}
        {conversation.ticket.resolvedAt && <p>Resolved · {displayTime(conversation.ticket.resolvedAt, dates)}</p>}
        {duplicate?.id === conversation.ticket.id && <p role="status">Your original ticket arrived. Review your edits in New ticket above.</p>}
        {conversation.older && thread.olderFailed && <p role="alert" className="support-error">Could not load earlier messages.</p>}
        {conversation.older && <button type="button" className="secondary" disabled={thread.olderPending} onClick={() => void thread.earlier()}>
          {thread.olderPending ? "Loading…" : thread.olderFailed ? "Retry loading earlier messages" : "Load earlier messages"}
        </button>}
        <span className="support-sr-only" role="status">
          {conversation.messages.at(-1)?.author === (asTeam ? "customer" : "team") && "Latest reply received. " + conversation.messages.length + " messages shown."}
        </span>
        <ol className="support-messages" aria-label="Messages">
          {conversation.messages.map((entry) => <li key={entry.id}>
            <header><strong>{entry.author === "team" ? "Usebydev Support" : asTeam ? "Customer" : "You"}</strong>
              <time dateTime={entry.createdAt}>{displayTime(entry.createdAt, dates)}</time>
            </header>
            <p>{entry.body}</p>
          </li>)}
        </ol>
        <p role="status" className="support-feedback">{result?.key === key ? result.text : ""}</p>
        {replyError && <p role="alert" className="support-error">{replyError}</p>}
        {!conversation.ticket.resolvedAt && <form className="support-form" aria-label="Reply to ticket" noValidate onSubmit={submitReply}>
          <div className="support-field">
            <label htmlFor={replyFieldId}>{asTeam ? "Reply as Support" : "Reply"}</label>
            <span aria-hidden="true">{reply.length}/{supportMessageLimit}</span>
            <span className="support-sr-only" id={replyFieldId + "-limit"}>Up to {supportMessageLimit} characters.</span>
            <textarea id={replyFieldId} ref={replyField} aria-describedby={replyFieldId + "-limit"} rows={3} value={reply} required maxLength={supportMessageLimit}
              disabled={!formEnabled} onChange={event => changeReply(event.target.value)} />
          </div>
          <span role="status" className="support-sr-only">
            {reply.length >= supportMessageLimit - 100 && (supportMessageLimit - reply.length) + " characters left."}
          </span>
          {reply && <p className="support-hint">You can switch tickets without losing this draft. Leaving Support clears it.</p>}
          <button type="submit" className="support-submit support-reply" disabled={!formEnabled || !reply.trim()}>
            {pending === "reply" ? "Sending…" : "Send reply"}
          </button>
        </form>}
      </> : !thread.error && <>
        <p className="support-sr-only" role="status">Loading conversation…</p>
        <div className="support-thread-skeleton" aria-hidden="true">
          {[0, 1].map((item) => <div className="support-skeleton-message" key={item}><span /><span /><span /></div>)}
        </div>
      </>}
    </section>}

    {signedIn && <ContactForm />}
    <WorkspaceHelp ready={!loading} />
  </div>;
}

function WorkspaceHelp({ ready = true }: { ready?: boolean }) {
  useSettingsTarget("support", ready);
  return (
    <details className="support-help">
      <summary>Workspace help</summary>
      <div className="support-help-topics">
        <details>
          <summary>Start or reopen a project</summary>
          <p id="start-a-project"><Link href="/build">Open Build</Link> to start a new project or choose one of your saved projects to continue working.</p>
        </details>
        <details>
          <summary>Preview or publish a website</summary>
          <p id="publish-a-website">Open the project in Build, review its preview, then use the project’s publish controls when it is ready.</p>
        </details>
        <details>
          <summary>Restore a project backup</summary>
          <p id="restore-a-backup">Open <SettingsLink href="/settings/privacy">Privacy &amp; Data</SettingsLink> and use Project backups to export or import a project backup file.</p>
        </details>
        <details>
          <summary>Preview on a phone</summary>
          <p id="preview-on-a-phone">Choose Mobile in the project editor to preview a smaller screen. To open a published website on a phone, use Website QR code and scan it with the phone’s camera.</p>
        </details>
        <details>
          <summary>Link a GitHub repository</summary>
          <p>Open a project from <SettingsLink href="/settings/source-control">Source Control</SettingsLink> and choose GitHub in the project toolbar to save its repository URL.</p>
        </details>
        <details>
          <summary>Manage a project’s website address</summary>
          <p id="project-domains">Open the project’s App hosting panel and choose Domains to review or update its website address.</p>
        </details>
      </div>
      <div className="support-help-actions">
        <Link className="secondary" href="/build">Open Build</Link>
        <SettingsLink className="secondary" href="/settings/privacy">Privacy &amp; Data</SettingsLink>
      </div>
    </details>
  );
}

function SupportAccount({ projects, account, checking, failed, refetch, initialSubject }: {
  initialSubject: string;
  projects?: Project[]; account?: string; checking: boolean; failed: boolean; refetch: () => Promise<unknown>;
}) {
  const [blocked, setBlocked] = useState(false);
  const [checkingAgain, setCheckingAgain] = useState(false);
  const block = useCallback(() => setBlocked(true), []);
  async function check() {
    setCheckingAgain(true);
    try {
      await refetch();
      setBlocked(false);
    } catch {
      setBlocked(true);
    } finally {
      setCheckingAgain(false);
    }
  }
  if (blocked || failed) return <div className="support-settings">
    <section className="appearance-card support-card support-retry">
      <h2>Check your account</h2>
      <p role="alert">We couldn’t verify your access. Your conversations are hidden until we can confirm your account.</p>
      <div className="support-pages">
        <button type="button" className="secondary" disabled={checkingAgain} onClick={() => void check()}>Retry</button>
        <Link className="secondary" href="/login?next=/settings/support">Sign in</Link>
      </div>
    </section>
    <RecoveryHelp />
    <ContactForm />
    <WorkspaceHelp />
  </div>;
  return <SupportDesk initialSubject={initialSubject} projects={projects} account={account} checking={checking} block={block} />;
}

export default function SupportSettings({ projects, initialSubject = "" }: { projects?: Project[]; initialSubject?: string }) {
  const session = useAccountSession();
  const account = session.data?.user.id;
  return <SupportAccount key={account ?? "guest"} initialSubject={initialSubject} projects={projects} account={account}
    checking={session.isPending && !account} failed={!!session.error} refetch={() => session.refetch()} />;
}
