"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { Check, ChevronRight } from "lucide-react";
import { useAccountSession } from "../auth/client";
import type { Project } from "../build/project-data";
import AppSelect from "../ui/app-select";
import { supportMessageLimit, supportProjectIdLimit, supportProjectNameLimit, supportSubjectLimit, supportTicketIdPattern } from "./support-data";
import type { SupportInbox, SupportThread, SupportTicket, TeamSupportTicket } from "./support-data";
import { SettingsLink } from "./settings-navigation";
import { workspaceDateFormatter } from "./workspace-region";
import "./support-settings.css";

const supportEndpoint = "/api/auth/workspace-support";
type SelectedTicket = { id: string; asTeam: boolean };

async function supportRequest<Data>(suffix = "", options?: { signal?: AbortSignal; body?: object }): Promise<Data> {
  const response = await fetch(supportEndpoint + suffix, {
    cache: "no-store", signal: options?.signal,
    ...(options?.body && {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(options.body),
    }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const message = response.status === 401 ? "Sign in to access your support tickets."
      : typeof data?.message === "string" ? data.message : "Support couldn’t complete that request. Try again.";
    throw new Error(message);
  }
  return data as Data;
}

function useSupportResource<Data>(path: string | undefined, revision: number) {
  const [snapshot, setSnapshot] = useState<{ path: string; data: Data; updatedAt: Date }>();
  const [error, setError] = useState<{ path: string; message: string }>();

  useEffect(() => {
    if (path === undefined) return;
    const resource = path;
    const controller = new AbortController();
    let loading = false;

    async function load() {
      if (loading) return;
      loading = true;
      try {
        const data = await supportRequest<Data>(resource, { signal: controller.signal });
        if (!controller.signal.aborted) {
          setSnapshot({ path: resource, data, updatedAt: new Date() });
          setError(undefined);
        }
      } catch (failure) {
        if (!controller.signal.aborted) setError({ path: resource, message: failure instanceof Error ? failure.message : "Support could not be loaded." });
      } finally {
        loading = false;
      }
    }

    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 30000);
    window.addEventListener("focus", load);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [path, revision]);

  return {
    snapshot: snapshot?.path === path ? snapshot : undefined,
    error: error?.path === path ? error?.message : undefined,
    accept(resource: string, data: Data) {
      setSnapshot({ path: resource, data, updatedAt: new Date() });
      setError(undefined);
    },
  };
}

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
          <span>{ticket.waitingOn === "team" ? "Awaiting Support" : asTeam ? "Awaiting customer" : "Support replied"}</span>
          <time dateTime={ticket.updatedAt}>{dates.format(new Date(ticket.updatedAt))}</time>
        </span>
        <ChevronRight size={17} aria-hidden="true" />
      </button>
    </li>)}
  </ul>;
}

function SupportDesk({ projects, signedIn, checking }: { projects?: Project[]; signedIn: boolean; checking: boolean }) {
  const subjectId = useId();
  const projectFieldId = useId();
  const messageId = useId();
  const replyFieldId = useId();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [projectId, setProjectId] = useState("");
  const [reply, setReply] = useState("");
  const [selected, setSelected] = useState<SelectedTicket>();
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState<"ticket" | "reply">();
  const [submissionError, setSubmissionError] = useState("");
  const [replyError, setReplyError] = useState("");
  const [notice, setNotice] = useState("");
  const ticketRequest = useRef<string | undefined>(undefined);
  const replyRequest = useRef<string | undefined>(undefined);
  const threadHeading = useRef<HTMLHeadingElement>(null);
  const ticketsHeading = useRef<HTMLHeadingElement>(null);
  const threadOpener = useRef<HTMLElement | null>(null);
  const inbox = useSupportResource<SupportInbox>(signedIn ? "" : undefined, revision);
  const thread = useSupportResource<SupportThread>(signedIn && selected ? `/${selected.id}` : undefined, revision);
  const threadId = thread.snapshot?.data.ticket.id;
  const dates = workspaceDateFormatter({ dateStyle: "medium", timeStyle: "short" });
  const syncTime = workspaceDateFormatter({ hour: "2-digit", minute: "2-digit" });
  const usableProjects = projects?.filter(({ id, name }) => id.trim() && id.length <= supportProjectIdLimit && name.trim()) ?? [];
  const related = usableProjects.find(({ id }) => id === projectId);
  const formEnabled = signedIn && !pending;
  const loading = checking || (signedIn && !inbox.snapshot && !inbox.error);

  useEffect(() => {
    function openLinkedTicket() {
      const id = window.location.hash.slice("#ticket-".length);
      if (window.location.hash.startsWith("#ticket-") && supportTicketIdPattern.test(id)) {
        threadOpener.current = null;
        setSelected({ id, asTeam: false });
        setReply("");
        setReplyError("");
        replyRequest.current = undefined;
      }
    }
    openLinkedTicket();
    window.addEventListener("hashchange", openLinkedTicket);
    return () => window.removeEventListener("hashchange", openLinkedTicket);
  }, []);

  useEffect(() => {
    if (threadId) threadHeading.current?.focus();
  }, [threadId, selected?.asTeam]);

  function openTicket(ticket: SelectedTicket, trigger?: HTMLElement) {
    if (ticket.id === selected?.id && ticket.asTeam === selected.asTeam) {
      threadHeading.current?.focus();
      return;
    }
    if (window.location.hash.startsWith("#ticket-")) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    threadOpener.current = trigger ?? null;
    setSelected(ticket);
    setReply("");
    setReplyError("");
    replyRequest.current = undefined;
  }

  function closeTicket() {
    if (window.location.hash.startsWith("#ticket-")) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    setSelected(undefined);
    const opener = threadOpener.current;
    (opener?.isConnected ? opener : ticketsHeading.current)?.focus();
    threadOpener.current = null;
  }

  function applySavedThread(saved: SupportThread, own: boolean) {
    const { ticket } = saved;
    thread.accept(`/${ticket.id}`, saved);
    const current = inbox.snapshot?.data;
    if (current) {
      const tickets = own || current.tickets.some(({ id }) => id === ticket.id)
        ? [ticket, ...current.tickets.filter(({ id }) => id !== ticket.id)] : current.tickets;
      const teamTickets = current.teamTickets?.map((entry) => entry.id === ticket.id ? { ...ticket, requester: entry.requester } : entry);
      inbox.accept("", { tickets, teamTickets });
    }
    setRevision((value) => value + 1);
  }

  function changeDraft() {
    ticketRequest.current = undefined;
    setSubmissionError("");
    setNotice("");
  }

  async function submitTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formEnabled || !subject.trim() || !message.trim()) return;
    setPending("ticket");
    setSubmissionError("");
    setNotice("");
    try {
      ticketRequest.current ??= crypto.randomUUID();
      const saved = await supportRequest<SupportThread>("/create", { body: {
        requestId: ticketRequest.current, subject, message,
        project: related ? { id: related.id, name: related.name.slice(0, supportProjectNameLimit) } : null,
      } });
      setSubject("");
      setMessage("");
      setProjectId("");
      ticketRequest.current = undefined;
      setNotice("Ticket submitted.");
      openTicket({ id: saved.ticket.id, asTeam: false });
      applySavedThread(saved, true);
    } catch (error) {
      setSubmissionError(error instanceof Error ? error.message : "Your ticket couldn’t be submitted. Try again.");
    } finally {
      setPending(undefined);
    }
  }

  async function submitReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !formEnabled || !reply.trim()) return;
    setPending("reply");
    setReplyError("");
    try {
      replyRequest.current ??= crypto.randomUUID();
      const saved = await supportRequest<SupportThread>(`/${selected.id}/reply`, { body: { requestId: replyRequest.current, message: reply, asTeam: selected.asTeam } });
      setReply("");
      replyRequest.current = undefined;
      applySavedThread(saved, !selected.asTeam);
    } catch (error) {
      setReplyError(error instanceof Error ? error.message : "Your reply couldn’t be sent. Try again.");
    } finally {
      setPending(undefined);
    }
  }

  const teamTickets = inbox.snapshot?.data.teamTickets;
  const ownTickets = inbox.snapshot?.data.tickets ?? [];
  const conversation = thread.snapshot?.data;
  const signInDestination = selected ? `/settings/support#ticket-${selected.id}` : "/settings/support";

  return <div className="support-settings" data-page-reload-pending={loading || undefined}>
    <section className="appearance-card support-card support-new-ticket" aria-labelledby="new-support-ticket">
      <h2 id="new-support-ticket">New ticket</h2>
      <p>Describe your issue with billing, builds, account access, or anything else.</p>
      <form className="support-form" aria-label="New ticket" noValidate onSubmit={(event) => void submitTicket(event)}>
        <div className="support-form-row">
          <div className="support-field">
            <label htmlFor={subjectId}>Subject</label><span aria-hidden="true">{subject.length}/{supportSubjectLimit}</span>
            <input id={subjectId} value={subject} maxLength={supportSubjectLimit} required disabled={!formEnabled}
              placeholder="Brief summary of your issue" onChange={(event) => { changeDraft(); setSubject(event.target.value); }} />
          </div>
          <div className="support-field">
            <label htmlFor={projectFieldId}>Related project</label>
            <AppSelect id={projectFieldId} label="Related project" withinWorkspace value={related?.id ?? ""} disabled={!formEnabled || projects === undefined}
              onChange={(value) => { changeDraft(); setProjectId(value); }}
              options={[{ value: "", label: "None" }, ...usableProjects.map(({ id, name }) => ({ value: id, label: `${name} · ${id.slice(0, 8)}` }))]} />
          </div>
        </div>
        <div className="support-field">
          <label htmlFor={messageId}>Message</label><span aria-hidden="true">{message.length}/{supportMessageLimit}</span>
          <textarea id={messageId} value={message} maxLength={supportMessageLimit} required disabled={!formEnabled}
            placeholder="Tell us what happened, what page you were on, what you expected, and what you need." rows={6}
            onChange={(event) => { changeDraft(); setMessage(event.target.value); }} />
        </div>
        <div className="support-form-footer">
          <p role="status" className="support-connection" data-connected={Boolean(inbox.snapshot && !inbox.error)}>
            {checking ? "Checking your sign-in…" : !signedIn ? "Sign in to submit a ticket."
              : inbox.error ? "Support connection interrupted." : inbox.snapshot
                ? `Support connected · synced ${syncTime.format(inbox.snapshot.updatedAt)}` : "Connecting to Support…"}
          </p>
          {signedIn || checking ? <button type="submit" className="support-submit" disabled={!formEnabled || !subject.trim() || !message.trim()}>
            {pending === "ticket" ? "Submitting…" : "Submit ticket"}
          </button> : <Link className="support-submit" href={`/login?next=${encodeURIComponent(signInDestination)}`}>Sign in</Link>}
        </div>
        <div role="status" className="support-feedback">{notice && <><Check size={16} aria-hidden="true" />{notice}</>}</div>
        {submissionError && <p role="alert" className="support-error">{submissionError}</p>}
      </form>
    </section>

    <section className="appearance-card support-card" aria-labelledby="your-support-tickets">
      <h2 id="your-support-tickets" ref={ticketsHeading} tabIndex={-1}>Your tickets</h2>
      <p>Your conversations with the Usebydev team.</p>
      {inbox.error && <div className="support-retry"><p role="alert">{inbox.error}</p>
        <button type="button" className="secondary" onClick={() => setRevision((value) => value + 1)}>Retry loading tickets</button>
      </div>}
      {loading && <>
        <p className="support-sr-only" role="status">Loading tickets…</p>
        <ul className="support-skeleton-list" aria-hidden="true">
          {[0, 1, 2].map((item) => <li className="support-skeleton-row" key={item}><span /><span /></li>)}
        </ul>
      </>}
      {ownTickets.length > 0 ? <TicketList tickets={ownTickets} selected={selected} disabled={Boolean(pending)} onOpen={openTicket} />
        : inbox.snapshot && !inbox.error ? <p className="support-empty">No tickets yet. Submit one above when you need help.</p> : null}
      {!signedIn && !checking && <p className="support-empty">Sign in to view your tickets.</p>}
    </section>

    {teamTickets && <section className="appearance-card support-card" aria-labelledby="support-team-inbox">
      <h2 id="support-team-inbox">Team inbox</h2>
      <p>Review and reply to customer tickets.</p>
      {teamTickets.length ? <TicketList tickets={teamTickets} asTeam selected={selected} disabled={Boolean(pending)} onOpen={openTicket} />
        : <p className="support-empty">No customer tickets yet.</p>}
    </section>}

    {signedIn && selected && <section className="appearance-card support-card support-thread" aria-labelledby="support-thread-heading">
      <div className="support-thread-heading">
        <h2 id="support-thread-heading" ref={threadHeading} tabIndex={-1}>{conversation?.ticket.subject ?? "Ticket conversation"}</h2>
        <button type="button" className="secondary" disabled={Boolean(pending)} onClick={closeTicket}>Close ticket</button>
      </div>
      {thread.error && <div className="support-retry"><p role="alert">{thread.error}</p>
        <button type="button" className="secondary" onClick={() => setRevision((value) => value + 1)}>Retry loading conversation</button>
      </div>}
      {conversation ? <>
        {conversation.ticket.project && <p>Related project · {conversation.ticket.project.name}</p>}
        <ol className="support-messages" aria-label="Messages">
          {conversation.messages.map((entry) => <li key={entry.id}>
            <header><strong>{entry.author === "team" ? "Usebydev Support" : selected.asTeam ? "Customer" : "You"}</strong>
              <time dateTime={entry.createdAt}>{dates.format(new Date(entry.createdAt))}</time>
            </header>
            <p>{entry.body}</p>
          </li>)}
        </ol>
        <form className="support-form" aria-label="Reply to ticket" noValidate onSubmit={(event) => void submitReply(event)}>
          <div className="support-field">
            <label htmlFor={replyFieldId}>{selected.asTeam ? "Reply as Support" : "Reply"}</label>
            <span aria-hidden="true">{reply.length}/{supportMessageLimit}</span>
            <textarea id={replyFieldId} rows={3} value={reply} required maxLength={supportMessageLimit} disabled={!formEnabled}
              onChange={(event) => { setReply(event.target.value); setReplyError(""); replyRequest.current = undefined; }} />
          </div>
          {replyError && <p role="alert" className="support-error">{replyError}</p>}
          <button type="submit" className="support-submit support-reply" disabled={!formEnabled || !reply.trim()}>
            {pending === "reply" ? "Sending…" : "Send reply"}
          </button>
        </form>
      </> : !thread.error && <>
        <p className="support-sr-only" role="status">Loading conversation…</p>
        <div className="support-thread-skeleton" aria-hidden="true">
          {[0, 1].map((item) => <div className="support-skeleton-message" key={item}><span /><span /><span /></div>)}
        </div>
      </>}
    </section>}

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
  </div>;
}

export default function SupportSettings({ projects }: { projects?: Project[] }) {
  const session = useAccountSession();
  const userId = session.data?.user.id;
  return <SupportDesk key={userId ?? "guest"} projects={projects} signedIn={Boolean(userId)} checking={session.isPending && !userId} />;
}
