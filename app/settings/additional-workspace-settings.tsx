import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { AccountSessionsSettings } from "../auth/account-sessions";
import { GitHubMark } from "../github/mark";
import AppSelect from "../ui/app-select";
import AccountSecuritySettings from "./account-security-settings";
import type { Project } from "../build/project-data";
import type { ProfileDetails } from "./profile-details";
import { settingsPageLabels } from "./settings-pages";
import type { SettingsPage } from "./settings-pages";
import NotificationSettings from "./notification-settings";
import LegalSettings from "./legal-settings";
import PrivacySettings from "./privacy-settings";
import SourceControlSettings from "./source-control-settings";
import SupportSettings from "./support-settings";
import type { WorkspaceNotifications } from "./use-workspace-notifications";
import TeamSettings from "./team-settings";
import WorkspaceAudit from "./workspace-audit";
import { loadWorkspaceDateFormat, workspaceDateFormatKey, workspaceDateFormats, workspaceDateFormatter } from "./workspace-region";
import type { WorkspaceDateFormat } from "./workspace-region";
import "./settings-detail.css";
import "./additional-workspace-settings.css";

type AdditionalSection = Exclude<SettingsPage, "profile" | "appearance" | "knowledge" | "skills" | "stacks" | "deployment" | "team">;

const descriptions: Record<Exclude<AdditionalSection, "security">, string> = {
  sessions: "Review the devices signed in to your Usebydev account.",
  audit: "Review account actions and project activity by date, action, or search term.",
  notifications: "Choose which alerts you receive and when you receive them.",
  support: "Contact the Usebydev team in-app. Replies appear here and in your notifications.",
  privacy: "Control how your profile is shared and manage your data, retention, and cookie preferences.",
  legal: "Read Usebydev’s legal documents and check your Terms of Service acceptance.",
  connectors: "Link GitHub repositories and choose external APIs for your projects.",
  "source-control": "Manage the GitHub repository links for your projects.",
  region: "Choose a date and time format for workspace activity and chat.",
  billing: "Review usage for projects saved in this browser.",
  plans: "Review what is available in this workspace.",
  about: "About the Usebydev workspace.",
};

function SettingsCard({ title, children }: { title: string; children: ReactNode }) {
  return <section className="appearance-card">
    <h2>{title}</h2>
    {children}
  </section>;
}

const dateFormatOptions = (Object.keys(workspaceDateFormats) as WorkspaceDateFormat[]).map((value) => ({
  value,
  label: workspaceDateFormats[value],
}));

function DateAndTimeSettings() {
  const [format, setFormat] = useState<WorkspaceDateFormat>();
  const [timeZone, setTimeZone] = useState<string>();
  const [feedback, setFeedback] = useState("Saved in this browser.");

  useEffect(() => {
    setFormat(loadWorkspaceDateFormat());
    setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  }, []);

  const sample = new Date(2026, 11, 14, 17, 30);
  const preview = format === undefined ? null : [
    workspaceDateFormatter({ year: "numeric", month: "2-digit", day: "2-digit" }, format).format(sample),
    workspaceDateFormatter({ timeStyle: "short" }, format).format(sample),
  ].join(" · ");

  function saveFormat(value: WorkspaceDateFormat) {
    try {
      localStorage.setItem(workspaceDateFormatKey, value);
      setFormat(value);
      setFeedback("Date and time format saved.");
    } catch {
      setFeedback("Your browser could not save this preference.");
    }
  }

  return <SettingsCard title="Workspace preferences">
    <dl className="workspace-detail-list">
      <div><dt>Interface language</dt><dd>English</dd></div>
      <div><dt>Time zone</dt><dd>Automatic{timeZone && ` · ${timeZone}`}</dd></div>
    </dl>
    <div className="settings-detail-field">
      <label htmlFor="workspace-date-format">Date and time format</label>
      <div className="settings-detail-select">
        <AppSelect
          id="workspace-date-format"
          label="Date and time format"
          value={format ?? ""}
          disabled={format === undefined}
          options={dateFormatOptions}
          onChange={saveFormat}
          describedBy="workspace-date-format-preview"
          withinWorkspace
        />
        <div id="workspace-date-format-preview" className="settings-detail-feedback region-format-preview">
          Format preview <span>{preview ?? "Loading…"}</span>
        </div>
        <div className="settings-detail-feedback" role="status">{feedback}</div>
      </div>
    </div>
  </SettingsCard>;
}

export default function AdditionalWorkspaceSettings({ section, profile, projects, currentProjectId, onManageGitHub, notificationSettings, notificationIds, onDismissNotification, onOpenSection, onProfileSaved, onProjectsChange }: {
  section: AdditionalSection | "team";
  profile: ProfileDetails;
  projects: Project[] | undefined;
  currentProjectId?: string;
  onManageGitHub?: () => void;
  notificationSettings: WorkspaceNotifications;
  notificationIds: string[];
  onDismissNotification: (id: string) => void;
  onOpenSection: (page: SettingsPage) => void;
  onProfileSaved: (profile: ProfileDetails) => void;
  onProjectsChange: (projects: Project[]) => void;
}) {
  if (section === "team") return <TeamSettings />;
  if (section === "security") return <AccountSecuritySettings email={profile.email} onProfileSaved={onProfileSaved} />;

  function sectionButton(page: SettingsPage, label = settingsPageLabels[page]) {
    return <button type="button" className="secondary" onClick={() => onOpenSection(page)}>{label}</button>;
  }

  function content() {
    switch (section) {
      case "sessions":
        return <AccountSessionsSettings />;
      case "audit":
        return <WorkspaceAudit projects={projects} />;
      case "notifications":
        return <NotificationSettings settings={notificationSettings} projects={projects} alertIds={notificationIds} onDismiss={onDismissNotification} />;
      case "support":
        return <SupportSettings projects={projects} />;
      case "privacy":
        return <PrivacySettings projects={projects} onProjectsRestored={onProjectsChange} />;
      case "legal":
        return <LegalSettings />;
      case "connectors":
        return <>
          <SettingsCard title="GitHub">
            <p>Paste a GitHub repository URL to link it to a project.</p>
            <div className="workspace-detail-actions">
              {onManageGitHub
                ? <button type="button" className="secondary" aria-haspopup="dialog" onClick={(event) => {
                  event.currentTarget.focus({ preventScroll: true });
                  onManageGitHub();
                }}>
                  <GitHubMark size={16} aria-hidden="true" /> Manage GitHub repository
                </button>
                : sectionButton("source-control", "Open Source Control")}
            </div>
          </SettingsCard>
          <SettingsCard title="External APIs">
            <p>To use an external API, name the provider, describe what your app should do with it, and include its documentation link in your project brief.</p>
            <p>Keep private API keys in your app’s server configuration.</p>
          </SettingsCard>
        </>;
      case "source-control":
        return <SourceControlSettings projects={projects} currentProjectId={currentProjectId} onProjectsChange={onProjectsChange} />;
      case "region":
        return <DateAndTimeSettings />;
      case "billing":
        return <SettingsCard title="Workspace usage">
          <dl className="workspace-detail-list">
            <div><dt>Saved projects</dt><dd>{projects?.length ?? "Loading…"}</dd></div>
            <div><dt>Projects with a published preview</dt><dd>{projects?.filter((project) => Boolean(project.publishedSite)).length ?? "Loading…"}</dd></div>
          </dl>
          <p>Billing, invoices, and payment methods require an account service.</p>
        </SettingsCard>;
      case "plans":
        return <SettingsCard title="Local workspace">
          <p>Your browser workspace includes project drafts, build plans, website previews, and project backups.</p>
          <p>Subscriptions and credit balances require an account service.</p>
        </SettingsCard>;
      case "about":
        return <SettingsCard title="Usebydev">
          <p>Create project briefs, review build plans, and preview websites in your browser workspace.</p>
          <div className="workspace-detail-actions"><Link className="secondary" href="/build">Open Build</Link>{sectionButton("support")}</div>
        </SettingsCard>;
    }
  }

  return <main className={`appearance-page settings-detail-page workspace-settings-page workspace-detail-page ${section}-page`} aria-labelledby="workspace-detail-title">
    <header className="appearance-heading">
      <h1 id="workspace-detail-title">{settingsPageLabels[section]}</h1>
      <p>{descriptions[section]}</p>
    </header>
    {content()}
  </main>;
}
