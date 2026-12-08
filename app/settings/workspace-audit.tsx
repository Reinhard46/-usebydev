"use client";

import { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { Download, Search } from "lucide-react";
import { useAccountSession } from "../auth/client";
import AppSelect from "../ui/app-select";
import { downloadFile } from "../build/project-data";
import type { Project, ProjectCheckpoint } from "../build/project-data";
import { auditDays, auditExportLimit, auditRanges } from "./audit-data";
import type { AccountAudit, AuditEvent, AuditRange } from "./audit-data";
import { workspaceDateFormatter } from "./workspace-region";
import "./workspace-audit.css";

const checkpointActions: Record<ProjectCheckpoint["kind"], string> = {
  initial: "Initial checkpoint created",
  manual: "Checkpoint saved",
  chat: "Chat updated",
  "before-build": "Checkpoint saved before build",
  build: "Build plan applied",
  "before-restore": "Undo checkpoint created",
  "before-clear": "Checkpoint saved before clearing chat",
};
const pageSize = 20;

function csvCell(value: string) {
  const safe = /^[\t\r\n]|^\s*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export default function WorkspaceAudit({ projects }: { projects?: Project[] }) {
  const heading = useId();
  const [range, setRange] = useState<AuditRange>("30");
  const [projectFilter, setProjectFilter] = useState("");
  const [action, setAction] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const [revision, setRevision] = useState(0);
  const [accountResult, setAccountResult] = useState<{ key: string; activity?: AccountAudit }>();
  const session = useAccountSession();
  const userId = session.data?.user.id;
  const params = new URLSearchParams({ days: range, action, q: query }).toString();
  const requestKey = userId && !projectFilter ? `${userId}:${params}:${revision}` : undefined;

  useEffect(() => {
    if (!requestKey) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/auth/workspace-audit?${params}`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Account activity could not be loaded.");
        const activity = await response.json() as AccountAudit;
        if (!controller.signal.aborted) setAccountResult({ key: requestKey, activity });
      } catch {
        if (!controller.signal.aborted) setAccountResult({ key: requestKey });
      }
    })();
    return () => controller.abort();
  }, [requestKey, params]);

  const currentResult = accountResult?.key === requestKey ? accountResult : undefined;
  const account = currentResult?.activity;
  const accountPending = !projectFilter && (session.isPending || Boolean(requestKey && !currentResult));
  const accountError = !projectFilter && Boolean(session.error || (currentResult && !account));
  const loading = accountPending || !projects;

  const today = new Date().toISOString().slice(0, 10);
  const days = auditDays(range, today);
  const firstDay = days[0];
  const projectEvents = useMemo(() => (projects ?? []).flatMap((project) => (project.checkpoints ?? []).flatMap((point): AuditEvent[] => {
    const timestamp = Date.parse(point.createdAt);
    if (!Number.isFinite(timestamp)) return [];
    const createdAt = new Date(timestamp).toISOString();
    const day = createdAt.slice(0, 10);
    if (day < firstDay || day > today) return [];
    return [{
      id: `project-${project.id}-${point.id}`, subject: project.name, projectId: project.id,
      createdAt, action: checkpointActions[point.kind] ?? "Project checkpoint", outcome: "succeeded",
    }];
  })), [projects, firstDay, today]);
  const projectScope = projectEvents.filter((event) => !projectFilter || projectFilter === event.projectId);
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
  const dates = workspaceDateFormatter({ dateStyle: "medium", timeStyle: "medium" });
  const chartDates = workspaceDateFormatter({ month: "short", day: "numeric", timeZone: "UTC" });

  function exportCsv() {
    const rows = events.slice(0, auditExportLimit).map(({ createdAt, subject, action, outcome, projectId, ipAddress }) =>
      [createdAt, action, subject, projectId ? "Project" : "Account", outcome, ipAddress ?? ""]);
    const csv = [["Timestamp (UTC)", "Action", "Subject", "Source", "Outcome", "IP address"], ...rows]
      .map((row) => row.map(csvCell).join(",")).join("\r\n");
    downloadFile(new Blob([csv + "\r\n"], { type: "text/csv;charset=utf-8" }), "usebydev-audit-log.csv");
  }

  return <div className="workspace-audit" data-page-reload-pending={(loading && !accountError) || undefined}>
    <div className="workspace-audit-top">
      <AppSelect label="Date range" value={range} options={auditRanges} onChange={(value) => {
        setRange(value);
        setVisibleCount(pageSize);
      }} />
      <button type="button" className="secondary" onClick={exportCsv} disabled={!events.length || loading || accountError}>
        <Download size={16} aria-hidden="true" />Export filtered CSV
      </button>
      <p>Exports include up to {auditExportLimit.toLocaleString()} matching records.</p>
    </div>
    {accountError && <div className="workspace-audit-status">
      <p role="alert">Account activity couldn’t be loaded.</p>
      <button type="button" className="secondary" onClick={() => {
        if (session.error) void session.refetch();
        setRevision((previous) => previous + 1);
      }}>Retry account activity</button>
    </div>}
    {!accountPending && !accountError && !userId && <p className="workspace-audit-status">
      <Link href="/login?next=/settings/audit">Sign in</Link> to include your account activity.
    </p>}
    <dl className="workspace-audit-stats" aria-label="Audit summary" aria-busy={loading}>
      <div className="appearance-card"><dt>Recorded actions</dt><dd>{loading ? "…" : count.toLocaleString()}</dd></div>
      <div className="appearance-card"><dt>Failed actions</dt><dd>{loading ? "…" : failed.toLocaleString()}</dd></div>
      <div className="appearance-card"><dt>Action types</dt><dd>{loading ? "…" : kinds.size}</dd></div>
      <div className="appearance-card"><dt>Days covered</dt><dd>{range}</dd></div>
    </dl>
    <section className="appearance-card workspace-audit-chart" aria-labelledby={`${heading}-chart`} aria-busy={loading}>
      <h2 id={`${heading}-chart`}>Activity by day</h2>
      {loading ? <p>Loading activity…</p> : count === 0 ? <p>No activity in this range.</p> : <>
        <ol className="audit-bars" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
          {days.map((day) => {
            const amount = daily.get(day) ?? 0;
            const label = `${chartDates.format(new Date(day))} UTC. ${amount} ${amount === 1 ? "event" : "events"}.`;
            return <li key={day}><span className="sr-only">{label}</span>
              <span aria-hidden="true" data-empty={!amount} style={{ height: amount ? `${(amount / highest) * 100}%` : undefined }} />
            </li>;
          })}
        </ol>
        <div className="audit-chart-axis"><span>{chartDates.format(new Date(firstDay))}</span><span>{chartDates.format(new Date(today))} · UTC</span></div>
      </>}
    </section>
    <form className="appearance-card workspace-audit-filters" onSubmit={(event) => {
      event.preventDefault();
      setQuery(search.trim());
      setVisibleCount(pageSize);
      setRevision((previous) => previous + 1);
    }}>
      <label><span>Action</span><AppSelect label="Action" value={action} onChange={(value) => {
        setAction(value);
        setVisibleCount(pageSize);
      }} options={[{ value: "", label: "All actions" }, ...Array.from(options).sort().map((label) => ({ value: label, label }))]} /></label>
      {Boolean(projects?.length) && <label><span>Project</span><AppSelect label="Project" value={projectFilter} onChange={(value) => {
        setProjectFilter(value);
        setVisibleCount(pageSize);
      }} options={[
        { value: "", label: "All activity" },
        ...(projects ?? []).map(({ id, name }) => ({ value: id, label: name })),
      ]} /></label>}
      <label className="workspace-audit-search"><span>Search</span><input type="search" name="audit-search"
        value={search} onChange={(event) => setSearch(event.target.value)} maxLength={200} placeholder="Action, account, project, or IP address" /></label>
      <button type="submit" className="secondary"><Search size={16} aria-hidden="true" />Search</button>
    </form>
    <section className="appearance-card workspace-audit-records" aria-labelledby={heading} aria-busy={loading}>
      <div className="workspace-audit-records-heading">
        <h2 id={heading}>Recorded activity</h2>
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
  </div>;
}
