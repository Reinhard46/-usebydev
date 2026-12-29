"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Download, RefreshCw, Search } from "lucide-react";
import { useAccountSession } from "../auth/client";
import AppSelect from "../ui/app-select";
import { downloadFile } from "../build/project-data";
import type { Project, ProjectCheckpoint } from "../build/project-data";
import { auditDays, auditExportLimit, auditRanges } from "./audit-data";
import type { AuditEvent, AuditRange } from "./audit-data";
import { useWorkspaceRegion } from "./use-workspace-region";
import { weekStartDay, workspaceDateFormatter } from "./workspace-region";
import { auditTimeOptions, inAuditPeriod, resolveAuditProject } from "./audit-data";
import { ownedProjectIds, projectAuditChanged, projectAuditStorageChanged } from "../build/project-audit";
import { useAuditActivity } from "./use-audit-activity";
import "./workspace-audit.css";

const checkpointActions: Record<ProjectCheckpoint["kind"], string> = {
  initial: "Initial checkpoint created",
  manual: "Checkpoint saved",
  chat: "Chat updated",
  "before-build": "Checkpoint saved before build",
  build: "Build plan applied",
  "before-restore": "Undo checkpoint created",
  "before-code": "Files recovery point created",
  "before-clear": "Checkpoint saved before clearing chat",
};
const pageSize = 20;

function csvCell(value: string) {
  const safe = /^[\t\r\n]|^\s*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

function exportCsv(events: AuditEvent[]) {
  const rows = events.slice(0, auditExportLimit).map(({ createdAt, subject, action, outcome, projectId, ipAddress }) =>
    [createdAt, action, subject, projectId ? "Project" : "Account", outcome, ipAddress ?? ""]);
  const csv = [["Timestamp (UTC)", "Action", "Subject", "Source", "Outcome", "IP address"], ...rows]
    .map((row) => row.map(csvCell).join(",")).join("\r\n");
  downloadFile(new Blob([csv + "\r\n"], { type: "text/csv;charset=utf-8" }), "usebydev-audit-log.csv");
}

type AuditProps = { projects?: Project[] };

export default function WorkspaceAudit({ projects }: AuditProps) {
  const session = useAccountSession();
  if (session.isPending && !session.data) return <p role="status">Loading activity…</p>;
  if (session.error) return <div className="workspace-audit-status">
    <p role="alert">We couldn’t check your sign-in.</p>
    <button type="button" className="secondary" onClick={() => void session.refetch()}>Retry</button>
  </div>;
  if (!session.data) return <SignIn />;
  const { user, session: current } = session.data;
  return <AuditPanel key={current.id} projects={projects} userId={user.id} sessionId={current.id}
    onExpired={() => void session.refetch()} />;
}

function SignIn() {
  return <div className="workspace-audit">
    <p className="workspace-audit-status" role="status">
      <Link href="/login?next=/settings/audit">Sign in</Link> to view your audit log.
    </p>
    <button type="button" className="secondary" disabled>
      <Download size={16} aria-hidden="true" /> Export filtered CSV
    </button>
  </div>;
}

function AuditPanel({ projects, userId, sessionId, onExpired }: AuditProps & {
  userId: string; sessionId: string; onExpired: () => void;
}) {
  const { preferences: region } = useWorkspaceRegion();
  const heading = useId();
  const [range, setRange] = useState<AuditRange>("30");
  const [selection, setSelection] = useState("");
  const [action, setAction] = useState("");
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const query = search.trim();
  const [owned, setOwned] = useState<Set<string>>(new Set());
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    let stopped = false;
    let generation = 0;
    async function loadOwnership() {
      const ticket = ++generation;
      try {
        const ids = await ownedProjectIds(userId, (projects ?? []).map(project => project.id));
        if (stopped || ticket !== generation) return;
        setOwned(ids);
        setStorageError(false);
      } catch {
        if (stopped || ticket !== generation) return;
        setOwned(new Set());
        setStorageError(true);
      }
    }
    const storage = (event: StorageEvent) => {
      if (projectAuditStorageChanged(event.key)) void loadOwnership();
    };
    void loadOwnership();
    window.addEventListener("storage", storage);
    window.addEventListener(projectAuditChanged, loadOwnership);
    return () => {
      stopped = true;
      window.removeEventListener("storage", storage);
      window.removeEventListener(projectAuditChanged, loadOwnership);
    };
  }, [projects, userId]);

  const available = useMemo(() => (projects ?? []).filter(project => owned.has(project.id)), [projects, owned]);
  const projectFilter = resolveAuditProject(selection, available);
  if (projectFilter !== selection) {
    setSelection(projectFilter);
    setAction("");
    setVisibleCount(pageSize);
  }

  const params = new URLSearchParams({ days: range, action, q: query });
  if (projectFilter && projectFilter !== "*") {
    params.set("scope", "project");
    params.delete("q");
  }
  const activity = useAuditActivity(sessionId, params.toString(), projectFilter, onExpired);
  const account = activity.activity;
  const through = account?.through ?? "";
  const today = through.slice(0, 10);
  const days = today ? auditDays(range, today) : [];
  const firstDay = days[0];
  const loading = !account;
  const projectEvents = useMemo(() => available.flatMap((project) => (project.checkpoints ?? []).flatMap((point): AuditEvent[] => {
    const timestamp = Date.parse(point.createdAt);
    if (!inAuditPeriod(timestamp, firstDay, through)) return [];
    const createdAt = new Date(timestamp).toISOString();
    return [{
      id: `project-${project.id}-${point.id}`, subject: project.name, projectId: project.id,
      createdAt, action: checkpointActions[point.kind] ?? "Project checkpoint", outcome: "succeeded",
    }];
  })), [available, firstDay, through]);
  const projectScope = projectEvents.filter((event) => projectFilter === "*" || projectFilter === event.projectId);
  const matchedProjects = projectScope.filter((event) =>
    (!action || action === event.action) && `${event.action} ${event.subject} ${event.outcome}`.toLowerCase().includes(query.toLowerCase()));
  const options = new Set([...projectScope.map((event) => event.action), ...(account?.actions ?? [])]);
  if (action) options.add(action);

  const daily = new Map<string, number>();
  const kinds = new Set<string>();
  let failed = 0;
  let count = matchedProjects.length;
  for (const event of matchedProjects) {
    const day = event.createdAt.slice(0, 10);
    daily.set(day, (daily.get(day) ?? 0) + 1);
    kinds.add(event.action);
  }
  for (const group of account?.groups ?? []) {
    daily.set(group.day, (daily.get(group.day) ?? 0) + group.count);
    kinds.add(group.action);
    count += group.count;
    failed += group.failed;
  }

  const events = [...matchedProjects, ...(account?.records ?? [])].sort((first, second) => second.createdAt.localeCompare(first.createdAt));
  const highest = Math.max(1, ...daily.values());
  const dates = workspaceDateFormatter(auditTimeOptions, region);
  const chartDates = workspaceDateFormatter({ month: "short", day: "numeric", timeZone: "UTC" }, region);

  function resetFilters() {
    setRange("30");
    setSelection("");
    setAction("");
    setSearch("");
    setVisibleCount(pageSize);
    activity.refresh();
  }
  // Only a successful re-fetch for the current session and filters can supply
  // the rows for this download. Never fall back to a previously displayed CSV.
  const downloaded = useRef(-1);
  const exportResult = activity.exportResult;
  useEffect(() => {
    if (!exportResult || downloaded.current === exportResult.revision) return;
    downloaded.current = exportResult.revision;
    if (events.length) exportCsv(events);
  }, [exportResult, events]);

  if (activity.failure === "signed-out") return <SignIn />;
  const unavailable = activity.failure === "unavailable";
  return <div className="workspace-audit" data-page-reload-pending={(loading && !unavailable) || undefined}>
    <div className="workspace-audit-top">
      <AppSelect label="Date range" value={range} options={auditRanges} onChange={(value) => {
        setRange(value);
        setVisibleCount(pageSize);
      }} />
      <button type="button" className="secondary" onClick={activity.refresh} disabled={activity.pending}>
        <RefreshCw size={16} aria-hidden="true" /> Refresh
      </button>
      <button type="button" className="secondary" disabled={!events.length || activity.pending || !account}
        onClick={activity.requestExport}>
        <Download size={16} aria-hidden="true" /> {activity.exporting ? "Checking access…" : "Export filtered CSV"}
      </button>
      <p>All times are UTC. {account && <>Last updated {dates.format(new Date(through))} UTC. </>}
        Exports include up to {auditExportLimit.toLocaleString()} matching records.</p>
    </div>
    {storageError && <p className="workspace-audit-status" role="status">Project history is unavailable in this browser.</p>}
    {unavailable && <div className="workspace-audit-status">
      <p role="alert">Account activity couldn’t be loaded. Totals and export are unavailable.</p>
      <button type="button" className="secondary" disabled={activity.pending} onClick={activity.refresh}>Retry account activity</button>
    </div>}
    {!unavailable && <>
      <dl className="workspace-audit-stats" aria-label="Audit summary" aria-busy={loading}>
        <div className="appearance-card"><dt>Recorded actions</dt><dd>{loading ? "…" : count.toLocaleString()}</dd></div>
        <div className="appearance-card"><dt>Failed actions</dt><dd>{loading ? "…" : failed.toLocaleString()}</dd></div>
        <div className="appearance-card"><dt>Action types</dt><dd>{loading ? "…" : kinds.size}</dd></div>
        <div className="appearance-card"><dt>Days covered</dt><dd>{range}</dd></div>
      </dl>
      <section className="appearance-card workspace-audit-chart" aria-labelledby={`${heading}-chart`} aria-busy={loading}>
        <h2 id={`${heading}-chart`}>Activity by day (UTC)</h2>
        {loading ? <p>Loading activity…</p> : count === 0 ? <p>No activity in this range.</p> : <>
          <ol className="audit-bars" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
            {days.map((day) => {
              const amount = daily.get(day) ?? 0;
              const label = `${chartDates.format(new Date(day))} UTC. ${amount} ${amount === 1 ? "event" : "events"}.`;
              const startsWeek = new Date(day).getUTCDay() === weekStartDay(region.weekStart);
              return <li key={day} data-week-start={startsWeek || undefined} title={startsWeek ? "Start of week · " + label : label}>
                <span className="sr-only">{startsWeek && "Start of week. "}{label}</span>
                <span aria-hidden="true" data-empty={!amount} style={{ height: amount ? `${(amount / highest) * 100}%` : undefined }} />
              </li>;
            })}
          </ol>
          <div className="audit-chart-axis"><span>{chartDates.format(new Date(firstDay))}</span><span>{chartDates.format(new Date(today))} · UTC</span></div>
        </>}
      </section>
    </>}
    <form className="appearance-card workspace-audit-filters" onSubmit={(event) => {
      event.preventDefault();
      setVisibleCount(pageSize);
      activity.refresh();
    }}>
      <label><span>Action</span><AppSelect label="Action" value={action} onChange={(value) => {
        setAction(value);
        setVisibleCount(pageSize);
      }} options={[{ value: "", label: "All actions" }, ...Array.from(options).sort().map((label) => ({ value: label, label }))]} /></label>
      {available.length > 0 && <label><span>Project</span><AppSelect label="Project" value={projectFilter} onChange={(value) => {
        setSelection(value);
        setAction("");
        setVisibleCount(pageSize);
      }} options={[
        { value: "", label: "Account only" },
        { value: "*", label: "All activity" },
        ...available.map(({ id, name }) => ({ value: id, label: name })),
      ]} /></label>}
      <label className="workspace-audit-search"><span>Search</span><input type="search" name="audit-search"
        value={search} onChange={(event) => { setSearch(event.target.value); setVisibleCount(pageSize); }}
        maxLength={200} placeholder="Action, account, project, or IP address" /></label>
      <button type="submit" className="secondary"><Search size={16} aria-hidden="true" /> Search</button>
      {(action || selection || search || range !== "30") &&
        <button type="button" className="secondary" onClick={resetFilters}>Reset filters</button>}
    </form>
    <p className="workspace-audit-status">Project history is available for projects created while signed in to this account on this browser.</p>
    {!unavailable && <>
      <section className="appearance-card workspace-audit-records" aria-labelledby={heading} aria-busy={loading}>
        <div className="workspace-audit-records-heading">
          <h2 id={heading}>Recorded activity (UTC)</h2>
          <span aria-live="polite">{loading ? "Loading…" : `${count.toLocaleString()} ${count === 1 ? "event" : "events"}`}</span>
        </div>
        {events.length > 0 ? <ul>
          {events.slice(0, visibleCount).map(({ id, subject, projectId, createdAt, action, outcome, ipAddress }) => <li key={id}>
            <time dateTime={createdAt} suppressHydrationWarning>{dates.format(new Date(createdAt))}</time>
            <div className="audit-record-description">
              <strong><span className="audit-outcome" data-outcome={outcome} aria-hidden="true" />{action}</strong>
              <p>{projectId ? <Link href={`/projects/${encodeURIComponent(projectId)}`}>{subject}</Link> : subject}</p>
            </div>
            <div className="audit-record-source"><span>{outcome === "succeeded" ? "Succeeded" : "Failed"}</span>
              <small>{ipAddress || (projectId ? "This browser" : "Account")}</small></div>
          </li>)}
        </ul> : !loading && <p>No records match the current filters.</p>}
        {visibleCount < events.length && <button type="button" className="secondary" onClick={() => setVisibleCount((previous) => previous + pageSize)}>See more</button>}
        {count > events.length && <p>Showing the latest matching records. Narrow the filters to view older activity.</p>}
      </section>
    </>}
  </div>;
}
