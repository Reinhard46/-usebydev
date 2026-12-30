"use client";

import { BuildUsage } from "../build/build-usage";
import Link from "next/link";
import { Component, createRef, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useProjectStorage } from "../build/project-scope";
import { planStatus } from "./plan-options";
import { billingUsage } from "./billing-usage";
import { Bell, ChevronDown, ChevronRight, CreditCard, Mail, ReceiptText } from "lucide-react";
import type { Project } from "../build/project-data";
import SettingSwitch from "./setting-switch";
import type { SettingsPage } from "./settings-pages";
import type { WorkspaceNotifications } from "./use-workspace-notifications";
import { useWorkspaceRegion } from "./use-workspace-region";
import "./billing-settings.css";

function formatSize(bytes: number, formatter: Intl.NumberFormat) {
  if (bytes < 1000) return formatter.format(bytes) + " B";
  if (bytes < 1_000_000) return formatter.format(bytes / 1000) + " KB";
  return formatter.format(bytes / 1_000_000) + " MB";
}

// Read the old position before React mutates the list. Native scroll anchoring
// alone does not protect controls below a list at the end of the document.
class ProjectList extends Component<{ children: ReactNode; expanded: boolean }> {
  private list = createRef<HTMLDivElement>();

  getSnapshotBeforeUpdate(previous: Readonly<{ expanded: boolean }>) {
    const list = this.list.current;
    if (!list || !previous.expanded || !this.props.expanded) return null;
    const focused = document.activeElement;
    const anchor = focused instanceof HTMLElement && list.contains(focused) ? focused : list;
    const rect = anchor.getBoundingClientRect();
    const dialog = list.closest("dialog");
    if (anchor === list && ((dialog?.scrollTop ?? window.scrollY) === 0 || rect.bottom > window.innerHeight)) return null;
    return { anchor, y: anchor === list ? rect.bottom : rect.top };
  }

  componentDidUpdate(_previous: unknown, _state: unknown, snapshot: { anchor: HTMLElement; y: number } | null) {
    if (!snapshot) return;
    const { anchor, y } = snapshot;
    const list = this.list.current;
    if (!anchor.isConnected) {
      list?.closest("section")?.querySelector<HTMLButtonElement>(".billing-details")?.focus({ preventScroll: true });
      return;
    }
    const rect = anchor.getBoundingClientRect();
    const delta = (anchor === list ? rect.bottom : rect.top) - y;
    if (delta) (anchor.closest("dialog") ?? window).scrollBy({ top: delta, behavior: "instant" });
  }

  render() {
    return <div ref={this.list} id="billing-projects" hidden={!this.props.expanded}>{this.props.children}</div>;
  }
}

type UsageProps = { projects?: Project[]; unreadable: boolean; retryProjects: () => void };

function WorkspaceUsage({ projects, locale, unreadable, retryProjects }: UsageProps & { locale: string }) {
  const { projectStorageKey } = useProjectStorage();
  const key = projectStorageKey && "usebydev.billing.details." + projectStorageKey;
  const [expanded, setExpanded] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const retrying = useRef(false);
  const usage = useMemo(() => projects && billingUsage(projects), [projects]);
  const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const incomplete = unreadable || !!usage?.incomplete;
  const unavailable = incomplete && !usage?.items.length;
  const totals = !unavailable && usage;
  const placeholder = unavailable ? "—" : "…";

  useLayoutEffect(() => {
    if (!key) return;
    try { setExpanded(sessionStorage.getItem(key) === "open"); } catch { /* Tab storage is optional. */ }
  }, [key]);

  function toggle() {
    setExpanded(!expanded);
    if (!key) return;
    try {
      if (expanded) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, "open");
    } catch { /* Keep the in-memory toggle usable. */ }
  }

  function rememberProject(id: string) {
    const link = document.getElementById("billing-project-" + id);
    if (!key || !link) return;
    const billingReturn = { key, id, top: link.getBoundingClientRect().top };
    window.history.replaceState({ ...window.history.state, billingReturn }, "");
  }

  useLayoutEffect(() => {
    if (retrying.current && !incomplete) {
      retrying.current = false;
      if (document.activeElement === document.body) button.current?.focus({ preventScroll: true });
    }
    if (!key || !usage) return;
    const { billingReturn, ...rest } = window.history.state ?? {};
    if (billingReturn?.key !== key) return;
    if (!expanded) {
      setExpanded(true);
      return;
    }
    window.history.replaceState(rest, "");
    const link = document.getElementById("billing-project-" + billingReturn.id);
    const target = link ?? button.current;
    if (!target) return;
    const top = Math.max(0, Math.min(billingReturn.top, window.innerHeight - target.offsetHeight));
    const scroller = target.closest("dialog") ?? window;
    scroller.scrollBy({ top: target.getBoundingClientRect().top - top, behavior: "instant" });
    target.focus({ preventScroll: true });
  }, [expanded, incomplete, key, usage]);

  return <section className="appearance-card" aria-labelledby="usage-title" aria-busy={!usage}>
    <div className="billing-heading">
      <h2 id="usage-title">Workspace usage</h2>
      <button ref={button} type="button" className="billing-details" aria-expanded={expanded} aria-controls="billing-projects"
        disabled={!usage} onClick={toggle}>
        Project details <ChevronDown size={16} aria-hidden="true" />
      </button>
    </div>
    <div className="billing-usage-note">
      <p className={incomplete ? "billing-reserve" : undefined}>
        Based on project data in this browser. Usage is included in your free plan.
      </p>
      {incomplete && <div className="billing-usage-error">
        <p role="alert">{unavailable ? "Project usage unavailable." : "Usage incomplete. Some data is unreadable."}</p>
        <button type="button" className="billing-link" onClick={() => {
          retrying.current = true;
          retryProjects();
        }}>Retry</button>
      </div>}
    </div>
    <dl className="billing-rows">
      <div><dt>Projects</dt><dd>{totals ? numbers.format(totals.items.length) : placeholder}</dd></div>
      <div><dt>Projects with preview links</dt><dd>{totals ? numbers.format(totals.previews) : placeholder}</dd></div>
      <div><dt>Checkpoints</dt><dd>{totals ? numbers.format(totals.checkpoints) : placeholder}</dd></div>
      <div><dt>Estimated project data</dt><dd>{totals ? formatSize(totals.bytes, numbers) : placeholder}</dd></div>
    </dl>
    <ProjectList expanded={expanded}>
      {usage?.items.length ? <ul aria-label="Project details">
        {usage.items.map(item => <li key={item.id}>
          <div>
            <Link id={"billing-project-" + item.id} onNavigate={() => rememberProject(item.id)}
              href={`/projects/${encodeURIComponent(item.id)}`} prefetch={false}>{item.name}</Link>
            <p>{item.preview ? "Preview link" : "Draft"} · {numbers.format(item.checkpoints)} {item.checkpoints === 1 ? "checkpoint" : "checkpoints"}</p>
          </div>
          <span>{formatSize(item.bytes, numbers)}</span>
        </li>)}
      </ul> : unavailable ? <p>Project details are unavailable.</p> : <div className="billing-heading">
        <p>No projects in this browser yet.</p>
        <Link className="secondary" href="/build">Open Build</Link>
      </div>}
    </ProjectList>
  </section>;
}

type BillingAlertKey = "billing" | "emailBilling";

function BillingAlert({ field, label, settings }: {
  field: BillingAlertKey; label: string; settings: WorkspaceNotifications;
}) {
  const row = useRef<HTMLDivElement>(null);
  const sequence = useRef(0);
  const restore = useRef(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<boolean>();
  const checked = settings.preferences[field];

  useLayoutEffect(() => {
    if (settings.ready && failed === checked) setFailed(undefined);
  }, [checked, failed, settings.ready]);

  async function change(value: boolean) {
    const latest = ++sequence.current;
    setFailed(undefined);
    setSaving(true);
    const saved = await settings.save(field, value, "inline");
    if (sequence.current !== latest) return;
    setSaving(false);
    if (!saved) setFailed(value);
  }

  useLayoutEffect(() => {
    if (!restore.current || !settings.ready) return;
    restore.current = false;
    if (document.activeElement === document.body) row.current?.querySelector("input")?.focus({ preventScroll: true });
  }, [settings.ready, saving]);

  return <div ref={row} className="billing-alert-row">
    <SettingSwitch label={label} icon={field === "billing" ? Bell : Mail}
      checked={settings.hasSnapshot && checked} onChange={settings.ready ? change : undefined} />
    <div className="billing-alert-state">
      {saving && <span role="status">Saving…</span>}
      {settings.ready && failed !== undefined && <>
        <span role="alert"><span className="sr-only">{label} </span>Not saved.</span>
        <button type="button" className="billing-link" aria-label={`Retry saving ${label}`}
          onClick={() => { restore.current = true; void change(failed); }}>Retry</button>
      </>}
    </div>
  </div>;
}

function BillingNotifications({ settings, openNotifications }: {
  settings: WorkspaceNotifications; openNotifications: () => void;
}) {
  const { ready, busy, loadingError, retrying, preferences, scope } = settings;
  const card = useRef<HTMLElement>(null);
  const restore = useRef(false);
  const loading = !ready && !loadingError;
  const masterOff = ready && !preferences.inApp;
  useLayoutEffect(() => {
    if (restore.current && ready && !loadingError) {
      restore.current = false;
      if (document.activeElement === document.body) card.current?.querySelector("input")?.focus({ preventScroll: true });
    }
  }, [ready, loadingError]);

  return <section ref={card} className="appearance-card notification-card notification-settings" aria-labelledby="billing-notifications-title"
    data-preferences-ready={ready} aria-busy={busy || loading || retrying}>
    <h2 id="billing-notifications-title">Billing notifications</h2>
    <p>Billing alerts are off during preview. You can save preferences for later.</p>
    <div className="billing-notice">
      {loadingError ? <>
        <p role="alert">{retrying ? "Retrying…" : ready ? "Alerts may be out of date." : "Couldn’t load alert settings."}</p>
        <button key="reload" type="button" className="billing-link" aria-disabled={retrying} onClick={() => {
          if (retrying) return;
          restore.current = true;
          settings.retry();
        }}>Retry</button>
      </> : masterOff ? <>
        <p role="status">In-app notifications are off.</p>
        <button key="notifications" type="button" className="billing-link" onClick={openNotifications}>Open Notifications</button>
      </> : <p role="status">{loading ? "Loading alert settings…" : scope === "browser"
        ? "Changes save in this browser only." : "Changes save to your account."}</p>}
    </div>
    <div aria-hidden={!ready || undefined}>
      <BillingAlert field="billing" label="In-app alerts" settings={settings} />
      <BillingAlert field="emailBilling" label="Email alerts" settings={settings} />
    </div>
  </section>;
}

export default function BillingSettings({ projects, unreadable, retryProjects, notifications, onOpenSection }: UsageProps & {
  notifications: WorkspaceNotifications;
  onOpenSection: (page: SettingsPage, followLink?: boolean) => void;
}) {
  const { preferences: region } = useWorkspaceRegion();
  const { projectStorageKey, userId } = useProjectStorage();
  const verified = !!projectStorageKey;
  const balance = new Intl.NumberFormat(region.locale, { style: "currency", currency: region.currency }).format(0);

  return <>
    <section className="appearance-card" aria-labelledby="billing-plan-title">
      <div className="billing-heading">
        <div>
          <h2 id="billing-plan-title">Current plan</h2>
          <div className="billing-plan">Free <span>{planStatus(verified, !!userId)}</span></div>
          <p>UseByDev is free during preview. Payments and paid upgrades are unavailable.</p>
        </div>
        <button type="button" className="secondary" onClick={() => onOpenSection("plans", true)}>
          Plans &amp; Credits <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
      <dl className="billing-rows">
        <div><dt>Amount due</dt><dd><bdi>{verified ? balance : "Unavailable"}</bdi></dd></div>
        <div><dt>Next payment</dt><dd>{verified ? "None scheduled" : "Unavailable"}</dd></div>
      </dl>
    </section>
    <BuildUsage busy={false} detailed />
      <WorkspaceUsage projects={projects} locale={region.locale} unreadable={unreadable} retryProjects={retryProjects} />
    <section className="appearance-card" aria-labelledby="billing-payments-title">
      <h2 id="billing-payments-title">Payment method &amp; invoices</h2>
      <dl className="billing-rows">
        <div><dt><CreditCard size={17} aria-hidden="true" />Payment method</dt><dd>No card required</dd></div>
        <div><dt><ReceiptText size={17} aria-hidden="true" />Invoices</dt><dd>No invoices yet</dd></div>
      </dl>
    </section>
    <BillingNotifications settings={notifications} openNotifications={() => onOpenSection("notifications")} />
  </>;
}
