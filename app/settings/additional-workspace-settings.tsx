import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { AccountSessionsSettings } from "../auth/account-sessions";
import AppSelect from "../ui/app-select";
import ProjectBackupControls from "../build/project-backup-controls";
import AccountSecuritySettings from "./account-security-settings";
import type { Project } from "../build/project-data";
import type { ProfileDetails } from "./profile-details";
import { settingsPageLabels } from "./settings-pages";
import type { SettingsPage } from "./settings-pages";
import NotificationSettings from "./notification-settings";
import SupportSettings from "./support-settings";
import type { WorkspaceNotifications } from "./use-workspace-notifications";
import TeamSettings from "./team-settings";
import WorkspaceAudit from "./workspace-audit";
import { loadWorkspaceDateFormat, workspaceDateFormatKey, workspaceDateFormats } from "./workspace-region";
import "./settings-detail.css";
import "./additional-workspace-settings.css";

type AdditionalSection = Exclude<SettingsPage, "profile" | "appearance" | "chat" | "knowledge" | "skills" | "stacks" | "connectors" | "deployment" | "team">;

const descriptions: Record<Exclude<AdditionalSection, "security">, string> = {
  sessions: "Review the devices signed in to your Usebydev account.",
  audit: "Review account actions and project activity by date, action, or search term.",
  notifications: "Choose which alerts you receive and when you receive them.",
  support: "Contact the Usebydev team in-app. Replies appear here and in your notifications.",
  privacy: "Manage copies of the project data saved in this browser.",
  legal: "Find the legal documents available for this workspace.",
  "source-control": "Review the repositories linked to your projects.",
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

function ProjectLink({ project, children }: { project: Project; children?: ReactNode }) {
  return <Link href={`/projects/${encodeURIComponent(project.id)}`}>{children ?? project.name}</Link>;
}

function DateAndRegionSettings() {
  const [format, setFormat] = useState("");
  const [browserSettings, setBrowserSettings] = useState<{ language: string; timeZone: string }>();
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    setFormat(loadWorkspaceDateFormat());
    setBrowserSettings({ language: navigator.language, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  }, []);

  return <SettingsCard title="Regional preferences">
    <dl className="workspace-detail-list">
      <div><dt>Interface language</dt><dd>English</dd></div>
      <div><dt>Browser language</dt><dd>{browserSettings?.language ?? "Loading…"}</dd></div>
      <div><dt>Time zone</dt><dd>{browserSettings?.timeZone ?? "Loading…"}</dd></div>
    </dl>
    <div className="settings-detail-field">
      <label htmlFor="workspace-date-format">Date and time format</label>
      <span className="settings-detail-select">
        <AppSelect id="workspace-date-format" label="Date and time format" value={format} onChange={(value) => {
          try {
            localStorage.setItem(workspaceDateFormatKey, value);
            setFormat(value);
            setFeedback("Date and time format saved.");
          } catch {
            setFeedback("Your browser could not save this preference.");
          }
        }} options={Object.entries(workspaceDateFormats).map(([value, label]) => ({ value, label }))} />
      </span>
    </div>
    {feedback && <p role="status">{feedback}</p>}
  </SettingsCard>;
}

export default function AdditionalWorkspaceSettings({ section, profile, projects, notificationSettings, notificationIds, onDismissNotification, onOpenSection, onProfileSaved, onProjectsRestored }: {
  section: AdditionalSection | "team";
  profile: ProfileDetails;
  projects: Project[] | undefined;
  notificationSettings: WorkspaceNotifications;
  notificationIds: string[];
  onDismissNotification: (id: string) => void;
  onOpenSection: (page: SettingsPage) => void;
  onProfileSaved: (profile: ProfileDetails) => void;
  onProjectsRestored: (projects: Project[]) => void;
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
        return <SettingsCard title="Workspace data">
          <p>Export a copy of your projects or add projects from a backup file. Your profile and projects are stored in this browser.</p>
          {projects && <ProjectBackupControls projectCount={projects.length} onProjectsRestored={onProjectsRestored} />}
        </SettingsCard>;
      case "legal":
        return <SettingsCard title="Workspace policies">
          <p>Site terms and a privacy policy are currently unavailable here.</p>
          <div className="workspace-detail-actions">{sectionButton("privacy", "View workspace data controls")}</div>
        </SettingsCard>;
      case "source-control": {
        const linked = projects?.filter((project) => Boolean(project.repository));
        return <SettingsCard title="GitHub repositories">
          <p>Open a project and use its GitHub menu to connect or change a repository.</p>
          {!linked ? <p>Loading repositories…</p> : linked.length ? <ul className="workspace-detail-list">
            {linked.map((project) => <li key={project.id}><div><ProjectLink project={project} /><p>{project.repository}</p></div></li>)}
          </ul> : <p>No repositories linked yet.</p>}
          <div className="workspace-detail-actions">{sectionButton("connectors")}</div>
        </SettingsCard>;
      }
      case "region":
        return <DateAndRegionSettings />;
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

  return <main className={`appearance-page settings-detail-page workspace-settings-page workspace-detail-page${section === "support" ? " support-page" : ""}`} aria-labelledby="workspace-detail-title">
    <header className="appearance-heading">
      <h1 id="workspace-detail-title">{settingsPageLabels[section]}</h1>
      <p>{descriptions[section]}</p>
    </header>
    {content()}
  </main>;
}
