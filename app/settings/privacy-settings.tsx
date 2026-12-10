"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useAccountSession } from "../auth/client";
import ProjectBackupControls from "../build/project-backup-controls";
import { downloadFile } from "../build/project-data";
import type { Project } from "../build/project-data";
import AppSelect from "../ui/app-select";
import CookiePreferences from "./cookie-preferences";
import { privacyDefaults, retentionOptions } from "./privacy-data";
import type { PrivacyPreferences, PrivacySnapshot } from "./privacy-data";
import SettingSwitch from "./setting-switch";
import "./privacy-settings.css";

const privacyEndpoint = "/api/auth/workspace-privacy";

async function privacyRequest(path: string, fallback: string, options?: RequestInit) {
  const response = await fetch(privacyEndpoint + path, { cache: "no-store", ...options });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message || fallback);
  }
  return response;
}

function PrivacyCard({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <section className="appearance-card privacy-card">
    <h2>{title}</h2>
    {description && <p className="privacy-card-description">{description}</p>}
    {children}
  </section>;
}

function AccountPrivacy({ signedIn, checkingSession }: { signedIn: boolean; checkingSession: boolean }) {
  const [privacy, setPrivacy] = useState<PrivacySnapshot>();
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const action = useRef(false);

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    privacyRequest("", "Could not load your privacy settings.", { signal: controller.signal })
      .then((response) => response.json())
      .then((data: PrivacySnapshot) => {
        if (!controller.signal.aborted) setPrivacy(data);
      })
      .catch((failure: Error) => {
        if (!controller.signal.aborted) setError(failure.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [signedIn, revision]);

  async function run(task: () => Promise<void>) {
    if (!privacy || action.current) return;
    action.current = true;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      await task();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not update your privacy settings.");
    } finally {
      action.current = false;
      setBusy(false);
    }
  }

  function savePreference<Key extends keyof PrivacyPreferences>(key: Key, value: PrivacyPreferences[Key]) {
    if (!privacy || privacy[key] === value) return;
    void run(async () => {
      setPrivacy({ ...privacy, [key]: value });
      try {
        const response = await privacyRequest("/preferences", "Could not save your preference.", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ [key]: value }),
        });
        setPrivacy(await response.json());
        setFeedback("Preference saved.");
      } catch (failure) {
        setPrivacy(privacy);
        throw failure;
      }
    });
  }

  function requestExport() {
    void run(async () => {
      const response = await privacyRequest("/export", "Could not request your export.", { method: "POST" });
      setPrivacy(await response.json());
      setFeedback("Your account export is ready to download.");
    });
  }

  function downloadExport() {
    void run(async () => {
      const response = await privacyRequest("/export", "Could not download your export.");
      downloadFile(await response.blob(), "usebydev-account-data.json");
      setFeedback("Account export downloaded.");
    });
  }

  const current = privacy ?? privacyDefaults;
  const status = checkingSession || loading || (signedIn && !privacy && !error)
    ? "Loading account privacy settings…"
    : feedback;

  return <>
    <PrivacyCard title="Profile visibility">
      <div className="privacy-row">
        <div>
          <h3 id="privacy-visibility">Visibility</h3>
          <p>Public profiles show your account display name in profile search. Private profiles are hidden. Project visibility is managed in each project.</p>
        </div>
        <div className="privacy-segments" role="group" aria-labelledby="privacy-visibility">
          {(["public", "private"] as const).map((visibility) => <button key={visibility} type="button"
            aria-pressed={current.visibility === visibility} disabled={!privacy} aria-disabled={busy || undefined}
            onClick={() => savePreference("visibility", visibility)}>{visibility === "public" ? "Public" : "Private"}</button>)}
        </div>
      </div>
      {current.visibility === "public" && current.profileId && <div className="privacy-links">
        <Link href={`/people/${current.profileId}`} prefetch={false}>View your public profile</Link>
        <Link href="/people">Search public profiles</Link>
      </div>}
      {!checkingSession && !signedIn && <p className="privacy-account-status"><Link href="/login?next=/settings/privacy">Sign in</Link> to manage your account preferences.</p>}
    </PrivacyCard>

    <PrivacyCard title="AI training & data use">
      <SettingSwitch label="Opt out of training" checked={current.trainingOptOut}
        description="Save your training preference to your account. Contact Support to confirm how your data is used."
        onChange={privacy ? (checked) => savePreference("trainingOptOut", checked) : undefined} />
    </PrivacyCard>

    <PrivacyCard title="Data retention" description="Usebydev saves these preferences to your account. To have data deleted, submit a request through Support.">
      <div className="privacy-row privacy-retention-row">
        <div>
          <h3>Chat history</h3>
          <p id="privacy-chat-detail">Preferred retention period for prompts, responses, and attachments in your AI builder conversations.</p>
        </div>
        <AppSelect label="Chat history" value={current.chatRetention} options={retentionOptions}
          onChange={(value) => savePreference("chatRetention", value)} disabled={!privacy} describedBy="privacy-chat-detail" withinWorkspace />
      </div>
      <div className="privacy-row privacy-retention-row">
        <div>
          <h3>Code snapshots</h3>
          <p id="privacy-snapshots-detail">Preferred retention period for project code snapshots used in the builder’s version history and rollback.</p>
        </div>
        <AppSelect label="Code snapshots" value={current.snapshotRetention} options={retentionOptions}
          onChange={(value) => savePreference("snapshotRetention", value)} disabled={!privacy} describedBy="privacy-snapshots-detail" withinWorkspace />
      </div>
    </PrivacyCard>

    <PrivacyCard title="Your data" description="Get a copy of your Usebydev account records and review your cookie preferences.">
      <div className="privacy-row">
        <div>
          <h3>Export account data</h3>
          <p>Request a JSON export of your account, settings, activity, and support conversations.</p>
        </div>
        <button className="secondary" type="button" disabled={!privacy} aria-disabled={busy || undefined}
          onClick={current.exportRequestedAt ? downloadExport : requestExport}>
          {current.exportRequestedAt ? "Download export" : "Request export"}
        </button>
      </div>
      <CookiePreferences />
      {status && <p className="privacy-account-status" role="status">{status}</p>}
      {error && <div className="privacy-account-status">
        <p role="alert">{error}</p>
        {!privacy && <button className="secondary" type="button" onClick={() => setRevision((value) => value + 1)}>Retry</button>}
      </div>}
    </PrivacyCard>
  </>;
}

export default function PrivacySettings({ projects, onProjectsRestored }: {
  projects: Project[] | undefined;
  onProjectsRestored: (projects: Project[]) => void;
}) {
  const session = useAccountSession();
  const userId = session.data?.user.id;
  return <div className="privacy-settings">
    <AccountPrivacy key={userId ?? "guest"} signedIn={Boolean(userId)} checkingSession={session.isPending} />
    <PrivacyCard title="Project backups" description="Export projects saved in this browser or add projects from a backup file.">
      {projects && <ProjectBackupControls projectCount={projects.length} onProjectsRestored={onProjectsRestored} />}
    </PrivacyCard>
  </div>;
}
