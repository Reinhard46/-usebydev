import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import AboutSettings from "./about-settings";
import { suggestedSubject, type SupportTopic } from "./about-data";
import { AccountSessionsSettings } from "../auth/account-sessions";
import { GitHubMark } from "../github/mark";
import RegionSettings from "./region-settings";
import AccountSecuritySettings from "./account-security-settings";
import BillingSettings from "./billing-settings";
import PlansSettings from "./plans-settings";
import type { Project } from "../build/project-data";
import type { WorkspaceProfileState } from "./use-workspace-profile";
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
import "./settings-detail.css";
import "./additional-workspace-settings.css";

type AdditionalSection = Exclude<SettingsPage, "profile" | "appearance" | "knowledge" | "skills" | "stacks" | "deployment" | "team">;

const descriptions: Record<Exclude<AdditionalSection, "security" | "region" | "about">, string> = {
  sessions: "Review the devices signed in to your Usebydev account.",
  audit: "Review account actions and project activity by date, action, or search term.",
  notifications: "Choose which alerts you receive and when you receive them.",
  support: "Contact the UseByDev team in-app. Replies appear here and in your notifications.",
  privacy: "Control how your profile is shared and manage your data, retention, and cookie preferences.",
  legal: "Read Usebydev’s legal documents and check your Terms of Service acceptance.",
  connectors: "Manage GitHub repository links and learn how to describe an external API.",
  "source-control": "Manage the GitHub repository links for your projects.",
  billing: "Review your plan, workspace usage and payments.",
  plans: "Review your workspace plan and explore future options.",
};

function SettingsCard({ title, children }: { title: string; children: ReactNode }) {
  return <section className="appearance-card">
    <h2>{title}</h2>
    {children}
  </section>;
}

function GitHubAvailability() {
  const [status, setStatus] = useState("Checking GitHub browsing…");
  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      try {
        const response = await fetch("/api/github/repositories?status=1", { cache: "no-store", signal: controller.signal });
        const result = response.ok && await response.json();
        if (!controller.signal.aborted) setStatus(result.state === "configured"
          ? "GitHub browsing is available in Source Control."
          : result.state === "unconfigured" ? "GitHub browsing isn’t set up. Paste a URL instead."
          : "Couldn’t check GitHub browsing. You can still paste a URL.");
      } catch {
        if (!controller.signal.aborted) setStatus("Couldn’t check GitHub browsing. You can still paste a URL.");
      }
    }
    void check();
    return () => controller.abort();
  }, []);
  return <p className="connector-availability" role="status">{status}</p>;
}

export default function AdditionalWorkspaceSettings({ section, profile, projects, projectsUnreadable, retryProjects, currentProjectId, onManageGitHub, notificationSettings, notificationIds, onDismissNotification, onOpenSection, supportTopic, onProjectsChange }: {
  section: AdditionalSection | "team";
  profile: WorkspaceProfileState;
  projects: Project[] | undefined;
  projectsUnreadable: boolean;
  retryProjects: () => void;
  currentProjectId?: string;
  onManageGitHub?: () => void;
  notificationSettings: WorkspaceNotifications;
  notificationIds: string[];
  onDismissNotification: (id: string) => void;
  onOpenSection: (page: SettingsPage, followLink?: boolean, topic?: SupportTopic) => void;
  supportTopic?: SupportTopic;
  onProjectsChange: (projects: Project[]) => void;
}) {
  if (section === "about") return <AboutSettings onOpenSection={onOpenSection} />;
  if (section === "region") return <RegionSettings />;
  if (section === "team") return <TeamSettings projectsReady={!!projects && !projectsUnreadable}
    onProjectsChange={onProjectsChange} retry={projectsUnreadable ? retryProjects : undefined} />;
  if (section === "security") return <AccountSecuritySettings profile={profile} />;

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
        return <SupportSettings projects={projects} initialSubject={suggestedSubject(supportTopic)} />;
      case "privacy":
        return <PrivacySettings projects={projects} onProjectsRestored={onProjectsChange} />;
      case "legal":
        return <LegalSettings />;
      case "connectors":
        return <>
          <SettingsCard title="GitHub">
            <p>{onManageGitHub
              ? "Open the repository manager to paste a GitHub URL for this project."
              : "Open Source Control, choose a project and paste a GitHub repository URL."}</p>
            <p>Saving a link stores the address in this browser. It doesn’t connect an account or sync code.</p>
            <div className="workspace-detail-actions">
              {onManageGitHub
                ? <button type="button" className="secondary" aria-haspopup="dialog" onClick={(event) => {
                  event.currentTarget.focus({ preventScroll: true });
                  onManageGitHub();
                }}>
                  <GitHubMark size={16} aria-hidden="true" /> Manage GitHub repository
                </button>
                : <button type="button" className="secondary" onClick={() => onOpenSection("source-control", true)}>Open Source Control</button>}
            </div>
            <GitHubAvailability />
          </SettingsCard>
          <SettingsCard title="External APIs">
            <p>For your project brief, name the provider, describe what your app should do with it, and include its documentation link.</p>
            <p>Keep private API keys in your app’s server configuration.</p>
          </SettingsCard>
        </>;
      case "source-control":
        return <SourceControlSettings projects={projects} currentProjectId={currentProjectId} unreadable={projectsUnreadable} retry={retryProjects} />;
      case "billing":
        return <BillingSettings projects={projects} unreadable={projectsUnreadable} retryProjects={retryProjects}
          notifications={notificationSettings} onOpenSection={onOpenSection} />;
      case "plans":
        return <PlansSettings onOpenBilling={() => onOpenSection("billing", true)} />;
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
