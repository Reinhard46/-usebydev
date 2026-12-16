"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { Bell, Clock3, Globe2, Mail, Monitor, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useAccountAvailability } from "../auth/availability";
import type { Project } from "../build/project-data";
import AppSelect from "../ui/app-select";
import NotificationSwitchToast from "./notification-switch-toast";
import type { PreferenceConfirmation } from "./notification-switch-toast";
import SettingSwitch from "./setting-switch";
import type { SwitchKey, WorkspaceNotice } from "./notification-preferences";
import type { WorkspaceNotifications } from "./use-workspace-notifications";
import { SettingsLink } from "./settings-navigation";
import { workspaceDateFormatter } from "./workspace-region";
import "./notification-settings.css";

type Preference = readonly [SwitchKey, string, string?];
const accountPreferences: Preference[] = [
  ["security", "Security", "Sign-ins, failed attempts, password and two-factor changes."],
  ["account", "Account changes", "Email and profile updates."],
  ["connectors", "GitHub repositories", "Repository links added to or removed from your projects."],
  ["projects", "Projects", "Drafts, preview updates, and publishing activity."],
  ["billing", "Billing alerts", "Invoices, payment failures, and plan changes."],
  ["team", "Messages from the team", "Support replies and direct workspace messages."],
];
const domainPreferences: Preference[] = [
  ["transfers", "Transfers", "A domain transfer starts, progresses, or completes."],
  ["dns", "DNS changes", "Records or nameservers change."],
  ["ssl", "SSL certificates", "A certificate is issued, renewed, or nearing expiry."],
  ["registrant", "WHOIS / registrant changes", "Registrant details change or need verification."],
];
const emailPreferences: Preference[] = [
  ["emailProjects", "Project updates", "Publishing updates from Usebydev."],
  ["emailMentions", "Mentions and comments", "Replies and mentions from connected collaboration services."],
  ["emailBilling", "Billing emails", "Invoices, payment failures, and plan changes."],
];
const timeOptions = Array.from({ length: 96 }, (_, index) => {
  const label = `${String(Math.floor(index / 4)).padStart(2, "0")}:${String((index % 4) * 15).padStart(2, "0")}`;
  return { value: label, label };
});

export function workspaceNoticeLink(notice: WorkspaceNotice) {
  if (notice.ticketId) return `/settings/support#ticket-${encodeURIComponent(notice.ticketId)}`;
  return notice.projectId ? `/projects/${encodeURIComponent(notice.projectId)}`
    : notice.topic === "connectors" ? "/settings/source-control" : notice.id.startsWith("account-") ? "/settings/audit" : "/settings/profile";
}

export function workspaceNoticeDetail(notice: WorkspaceNotice) {
  if (!notice.id.startsWith("account-")) return notice.detail;
  const time = notice.createdAt ?? notice.detail;
  if (!time || !Number.isFinite(Date.parse(time))) return "";
  return workspaceDateFormatter({ dateStyle: "medium", timeStyle: "short" }).format(new Date(time));
}

function PreferenceCard({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <section className="appearance-card notification-card" aria-label={title}>
    <h2>{title}</h2>
    {description && <p>{description}</p>}
    {children}
  </section>;
}

export default function NotificationSettings({ settings, projects, alertIds, onDismiss }: {
  settings: WorkspaceNotifications;
  projects?: Project[];
  alertIds: string[];
  onDismiss: (id: string) => void;
}) {
  const availability = useAccountAvailability();
  const { preferences, busy, ready } = settings;
  const [confirmations, setConfirmations] = useState<PreferenceConfirmation[]>([]);
  const nextConfirmation = useRef(0);
  const dismissConfirmation = useCallback((id: number) => {
    setConfirmations((items) => items.filter((item) => item.id !== id));
  }, []);
  const zoneOptions = useMemo(() => {
    if (!preferences.quiet) return [];
    const zones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
    const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return [...new Set([device, preferences.quietZone, "UTC", ...zones])]
      .map((value) => ({ value, label: value.replaceAll("_", " ") }));
  }, [preferences.quiet, preferences.quietZone]);

  async function dismissNotice(button: HTMLButtonElement, action: () => void | Promise<boolean>) {
    const list = button.closest("ul");
    const row = button.closest("li");
    const next = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector("button");
    const heading = list?.closest("section")?.querySelector("h2");
    const result = await action();
    if (result === false || (document.activeElement !== button && document.activeElement !== document.body)) return;
    if (next instanceof HTMLElement && next.isConnected) next.focus();
    else if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
  }

  const alerts = preferences.inApp && preferences.projects
    ? alertIds.flatMap((id) => projects?.find((project) => project.id === id) ?? []) : [];

  async function changeSwitch(key: SwitchKey, label: string, enabled: boolean, input: HTMLInputElement) {
    if (!await settings.save(key, enabled)) return;
    const confirmation = { id: ++nextConfirmation.current, label, message: enabled ? "Turned on" : "Turned off", trigger: input };
    setConfirmations((items) => [...items.filter((item) => item.trigger !== input).slice(-2), confirmation]);
  }

  function switches(options: Preference[], icon: LucideIcon) {
    return <div className="notification-rows">{options.map(([key, label, description]) => <SettingSwitch key={key}
      label={label} description={description} icon={icon} checked={preferences[key]}
      onChange={ready ? (value, input) => void changeSwitch(key, label, value, input) : undefined} />)}</div>;
  }

  return <><div className="notification-settings" aria-busy={busy} data-preferences-ready={ready}
    data-page-reload-pending={(!ready && !settings.loadingError) || undefined}>
    {settings.loadingError && <div className="workspace-detail-actions notification-issue">
      <p role="alert">{settings.sessionError ? "We could not verify your account. Changes are paused."
        : settings.scope === "browser" ? "Couldn’t read preferences in this browser. Changes are paused."
        : ready ? "Refresh failed. Notifications may be out of date." : "Account notifications could not be loaded."}</p>
      <button type="button" className="secondary" onClick={settings.retry}>Retry</button>
    </div>}
    <div className="notification-feedback" aria-live="polite">
      {!ready ? !settings.loadingError && "Loading preferences…"
        : settings.scope === "browser" ? "Changes save automatically in this browser only."
        : "Changes save automatically to your account."}
    </div>
    {settings.failure && <p role="alert" className="notification-issue">{settings.failure}</p>}
    <PreferenceCard title="Account activity" description="Choose which events appear in the notification bell.">
      {switches(accountPreferences, Bell)}
      <p>Billing alerts are preference only until billing is connected. Team alerts include support replies.</p>
    </PreferenceCard>
    <PreferenceCard title="Domain events" description="Domain service not connected. You can save preferences, but domain alerts are unavailable.">
      {switches(domainPreferences, Globe2)}
    </PreferenceCard>
    <PreferenceCard title="Email" description={!availability ? "Checking email delivery…"
      : availability.failed ? "Could not check email delivery."
      : !availability.mail ? "Email delivery is not connected. These switches save preferences only."
      : settings.scope === "browser" ? "Sign in to receive project emails." : "Project emails are sent when a site is published."}>
      {availability?.failed && <button type="button" className="secondary" onClick={availability.retry}>Check again</button>}
      {switches(emailPreferences, Mail)}
      <p>Mentions and billing emails need their respective services. These preferences are saved for later.</p>
      <div className="notification-required">
        <ShieldCheck size={17} aria-hidden="true" /><div><strong>Security alerts</strong><p>{availability?.mail ? "Required account messages bypass quiet hours." : "Required email alerts need an active email sender."}</p></div>
        <span>{availability?.mail ? "Required" : "Unavailable"}</span>
      </div>
    </PreferenceCard>
    <PreferenceCard title="In-app">
      {switches([
        ["inApp", "In-app notifications", "Show alerts in your workspace."],
        ["sound", "Notification sound", "Play a sound for new alerts."],
        ["generationSound", "Generation complete sound", "Play when a preview is ready, even with in-app alerts off. Quiet hours still apply."],
      ], Bell)}
    </PreferenceCard>
    <PreferenceCard title="Browser push" description="Push service not connected. Saving this preference will not enable background alerts.">
      {switches([["push", "Browser push preference", "No browser permission is requested until a service is connected."]], Monitor)}
    </PreferenceCard>
    <PreferenceCard title="Quiet hours" description="Pause sounds and optional email delivery during this window.">
      {switches([["quiet", "Enable quiet hours"]], Clock3)}
      {preferences.quiet && <div className="notification-times">
        {(["quietStart", "quietEnd"] as const).map((key) => {
          const label = key === "quietStart" ? "Start time" : "End time";
          const value = preferences[key];
          const options = timeOptions.some((option) => option.value === value) ? timeOptions
            : [...timeOptions, { value, label: value }].sort((first, second) => first.value.localeCompare(second.value));
          return <label key={key}><span>{label}</span><AppSelect label={label} value={value} options={options}
            disabled={!ready} onChange={(time) => settings.save(key, time)} /></label>;
        })}
        <label className="notification-zone"><span>Time zone</span>
          <AppSelect label="Time zone" value={preferences.quietZone} options={zoneOptions}
            searchPlaceholder="Search time zones" disabled={!ready} onChange={(zone) => settings.save("quietZone", zone)} />
        </label>
        <p>Equal times pause sounds and optional emails all day. The selected time zone stays in effect when you travel.</p>
        <p role="status">{settings.feedback}</p>
      </div>}
    </PreferenceCard>
    <PreferenceCard title="Recent notifications">
      {!ready ? <p>{settings.loadingError ? "Notifications unavailable." : "Loading notifications…"}</p>
        : alerts.length || settings.notices.length ? <ul className="workspace-detail-list">
        {alerts.map((project) => <li key={project.id}>
          <div><Link href={`/projects/${encodeURIComponent(project.id)}`}>{project.name}</Link><p>Publishing needs your attention.</p></div>
          <button type="button" className="secondary" aria-label={`Dismiss alert for ${project.name}`} onClick={(event) => void dismissNotice(event.currentTarget, () => onDismiss(project.id))}>Dismiss</button>
        </li>)}
        {settings.notices.map((notice) => <li key={notice.id}>
          <div><SettingsLink href={workspaceNoticeLink(notice)}>{notice.title}</SettingsLink><p>{workspaceNoticeDetail(notice)}</p></div>
          <button type="button" className="secondary" aria-label={`Dismiss ${notice.title}`} onClick={(event) => void dismissNotice(event.currentTarget, () => settings.dismiss(notice.id))}>Dismiss</button>
        </li>)}
      </ul> : <p>{!preferences.inApp ? "In-app notifications are off." : settings.loadingError ? "Notifications unavailable." : "No notifications to show."}</p>}
    </PreferenceCard>
  </div>
    <ul className="notification-switch-toasts" aria-label="Preference confirmations" aria-live="polite" aria-relevant="additions">
      {confirmations.map((confirmation) => <NotificationSwitchToast key={confirmation.id} confirmation={confirmation} onDismiss={dismissConfirmation} />)}
    </ul>
  </>;
}
