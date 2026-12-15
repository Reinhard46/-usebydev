"use client";

import Link from "next/link";
import { useLayoutEffect, useMemo, useState } from "react";
import { Bell, ChevronDown, ChevronRight, CreditCard, Mail, ReceiptText } from "lucide-react";
import type { Project } from "../build/project-data";
import SettingSwitch from "./setting-switch";
import type { SettingsPage } from "./settings-pages";
import type { WorkspaceNotifications } from "./use-workspace-notifications";
import { defaultWorkspaceRegion, loadWorkspaceRegion } from "./workspace-region";
import "./billing-settings.css";

function projectUsage(project: Project) {
  return {
    id: project.id,
    name: project.name,
    preview: Boolean(project.publishedSite),
    checkpoints: project.checkpoints?.length ?? 0,
    // Size of the project's JSON, independent of browser storage quotas or hosting.
    bytes: new Blob([JSON.stringify(project)]).size,
  };
}

function formatSize(bytes: number, formatter: Intl.NumberFormat) {
  if (bytes < 1000) return formatter.format(bytes) + " B";
  if (bytes < 1_000_000) return formatter.format(bytes / 1000) + " KB";
  return formatter.format(bytes / 1_000_000) + " MB";
}

function WorkspaceUsage({ projects, locale }: { projects?: Project[]; locale: string }) {
  const [expanded, setExpanded] = useState(false);
  const items = useMemo(() => projects?.map(projectUsage), [projects]);
  const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const totalBytes = items?.reduce((sum, item) => sum + item.bytes, 0);

  return <section className="appearance-card" aria-labelledby="usage-title" aria-busy={!items}>
    <div className="billing-heading">
      <h2 id="usage-title">Workspace usage</h2>
      <button type="button" className="billing-details" aria-expanded={expanded} aria-controls="billing-projects"
        disabled={!items} onClick={() => setExpanded(!expanded)}>
        Project details <ChevronDown size={16} aria-hidden="true" />
      </button>
    </div>
    <p>Based on project data in this browser. Usage is included in your free plan.</p>
    <dl className="billing-rows">
      <div><dt>Projects</dt><dd>{items ? numbers.format(items.length) : "…"}</dd></div>
      <div><dt>Projects with preview links</dt><dd>{items ? numbers.format(items.filter(item => item.preview).length) : "…"}</dd></div>
      <div><dt>Checkpoints</dt><dd>{items ? numbers.format(items.reduce((sum, item) => sum + item.checkpoints, 0)) : "…"}</dd></div>
      <div><dt>Estimated project data</dt><dd>{totalBytes === undefined ? "…" : formatSize(totalBytes, numbers)}</dd></div>
    </dl>
    <div id="billing-projects" hidden={!expanded}>
      {items?.length ? <ul aria-label="Project details">
        {items.map(item => <li key={item.id}>
          <div>
            <Link href={`/projects/${encodeURIComponent(item.id)}`} prefetch={false}>{item.name || "Untitled project"}</Link>
            <p>{item.preview ? "Preview link" : "Draft"} · {numbers.format(item.checkpoints)} {item.checkpoints === 1 ? "checkpoint" : "checkpoints"}</p>
          </div>
          <span>{formatSize(item.bytes, numbers)}</span>
        </li>)}
      </ul> : <div className="billing-heading">
        <p>No projects in this browser yet.</p>
        <Link className="secondary" href="/build">Open Build</Link>
      </div>}
    </div>
  </section>;
}

export default function BillingSettings({ projects, notifications, onOpenSection }: {
  projects?: Project[];
  notifications: WorkspaceNotifications;
  onOpenSection: (page: SettingsPage) => void;
}) {
  const [region, setRegion] = useState(defaultWorkspaceRegion);
  useLayoutEffect(() => setRegion(loadWorkspaceRegion()), []);
  const { preferences, ready, save, busy, failure, loadingError } = notifications;
  const balance = new Intl.NumberFormat(region.locale, { style: "currency", currency: region.currency }).format(0);

  return <>
    <section className="appearance-card" aria-labelledby="billing-plan-title">
      <div className="billing-heading">
        <div>
          <h2 id="billing-plan-title">Current plan</h2>
          <div className="billing-plan">Free <span>Active</span></div>
        </div>
        <button type="button" className="secondary" onClick={() => onOpenSection("plans")}>
          Plans &amp; Credits <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
      <dl className="billing-rows">
        <div><dt>Amount due</dt><dd><bdi>{balance}</bdi></dd></div>
        <div><dt>Next payment</dt><dd>None scheduled</dd></div>
      </dl>
    </section>
    <WorkspaceUsage projects={projects} locale={region.locale} />
    <section className="appearance-card" aria-labelledby="billing-payments-title">
      <h2 id="billing-payments-title">Payment method &amp; invoices</h2>
      <dl className="billing-rows">
        <div><dt><CreditCard size={17} aria-hidden="true" />Payment method</dt><dd>No card required</dd></div>
        <div><dt><ReceiptText size={17} aria-hidden="true" />Invoices</dt><dd>No invoices yet</dd></div>
      </dl>
    </section>
    <section className="appearance-card notification-card notification-settings" aria-labelledby="billing-notifications-title"
      data-preferences-ready={ready} aria-busy={busy}>
      <h2 id="billing-notifications-title">Billing notifications</h2>
      <p>Billing service not connected. You can save preferences for future billing alerts.</p>
      <SettingSwitch label="In-app alerts" icon={Bell} checked={preferences.billing}
        onChange={ready ? value => void save("billing", value) : undefined} />
      <SettingSwitch label="Email alerts" icon={Mail} checked={preferences.emailBilling}
        onChange={ready ? value => void save("emailBilling", value) : undefined} />
      {ready && !preferences.inApp && <p>In-app notifications are off. <button type="button" className="billing-link"
        onClick={() => onOpenSection("notifications")}>Open Notifications</button></p>}
      {loadingError && <div className="billing-heading">
        <p role="alert">Couldn’t load your notification preferences.</p>
        <button type="button" className="secondary" onClick={notifications.retry}>Retry</button>
      </div>}
      {failure && <p role="alert">{failure}</p>}
    </section>
  </>;
}
