"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useAccountSession } from "../auth/client";
import ProjectBackupControls from "../build/project-backup-controls";
import { downloadFile } from "../build/project-data";
import type { Project } from "../build/project-data";
import AppSelect from "../ui/app-select";
import CookiePreferences from "./cookie-preferences";
import { readPrivacySnapshot, privacyDefaults, retentionOptions } from "./privacy-data";
import type { PrivacyPreferences, PrivacySnapshot } from "./privacy-data";
import SettingSwitch from "./setting-switch";
import "./privacy-settings.css";

const privacyEndpoint = "/api/auth/workspace-privacy";

class AccountChanged extends Error {}

async function privacyRequest(account: string, path: string, signal: AbortSignal, payload?: object) {
  const response = await fetch(privacyEndpoint + path, {
    cache: "no-store", signal,
    headers: { "X-Privacy-Account": account, ...(payload && { "Content-Type": "application/json" }) },
    ...(payload && { method: "POST", body: JSON.stringify(payload) }),
  });
  if (response.status === 401 || response.status === 409) throw new AccountChanged();
  if (!response.ok) throw new Error("Could not confirm this request.");
  const data = await response.json();
  if (data?.accountId !== undefined && data.accountId !== account) throw new AccountChanged();
  return data;
}

type Field = keyof PrivacyPreferences | "export";
type Notice = { field: Field; text: string; failed?: boolean };

function PrivacyCard({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <section className="appearance-card privacy-card">
    <h2>{title}</h2>
    {description && <p className="privacy-card-description">{description}</p>}
    {children}
  </section>;
}

function AccountPrivacy({ account, onExpired }: { account?: string; onExpired: () => void }) {
  const [privacy, setPrivacy] = useState<PrivacySnapshot>();
  const [unavailable, setUnavailable] = useState(false);
  const [pending, setPending] = useState<Field>();
  const [notice, setNotice] = useState<Notice>();
  const active = useRef<AbortController | null>(null);
  const writing = useRef(false);

  const refresh = useCallback(async () => {
    if (!account || writing.current) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setUnavailable(false);
    try {
      const data = await privacyRequest(account, "", controller.signal);
      if (controller.signal.aborted) return;
      setPrivacy(readPrivacySnapshot(data, account));
      setNotice(undefined);
    } catch (err) {
      if (controller.signal.aborted) return;
      setPrivacy(undefined);
      if (err instanceof AccountChanged) onExpired();
      else setUnavailable(true);
    }
  }, [account, onExpired]);

  useEffect(() => {
    function check() { if (!document.hidden) void refresh(); }
    void refresh();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      active.current?.abort();
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [refresh]);

  async function run(field: Field, value?: PrivacyPreferences[keyof PrivacyPreferences]) {
    if (!account || !privacy || writing.current) return;
    writing.current = true;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const signal = controller.signal;
    const exporting = field === "export";
    const downloading = exporting && !!privacy.exportRequestedAt;
    setPending(field);
    setNotice(undefined);
    try {
      const body = exporting ? (downloading ? undefined : {}) : { [field]: value };
      const data = await privacyRequest(account, exporting ? "/export" : "/preferences", signal, body);
      if (signal.aborted) return;
      if (downloading) {
        if (data?.account?.id !== account) throw new AccountChanged();
        downloadFile(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), "usebydev-account-data.json");
        setNotice({ field, text: "Account export downloaded." });
      } else {
        const saved = readPrivacySnapshot(data, account);
        if (field === "export" ? !saved.exportRequestedAt : saved[field] !== value) throw new Error();
        setPrivacy(saved);
        setNotice({ field, text: exporting ? "Your account export is ready to download." : "Preference saved." });
      }
    } catch (err) {
      if (signal.aborted) return;
      if (err instanceof AccountChanged) return onExpired();
      // The server may have saved a change even when its response was lost.
      setNotice({ field, text: "Checking the saved setting…" });
      try {
        const data = await privacyRequest(account, "", signal);
        if (signal.aborted) return;
        const saved = readPrivacySnapshot(data, account);
        setPrivacy(saved);
        const confirmed = field === "export" ? !downloading && !!saved.exportRequestedAt : saved[field] === value;
        setNotice({ field, failed: !confirmed, text: confirmed ? "Saved setting confirmed."
          : downloading ? "Download failed. Try again."
          : field === "visibility" && value === "public" ? "Could not make your profile public. Check that your email is verified."
          : "Change not saved. Check your connection and try again." });
      } catch (failure) {
        if (signal.aborted) return;
        setPrivacy(undefined);
        if (failure instanceof AccountChanged) onExpired();
        else setUnavailable(true);
      }
    } finally {
      writing.current = false;
      if (!signal.aborted) setPending(undefined);
    }
  }

  const signedIn = !!account;
  const current = privacy ?? privacyDefaults;
  const disabled = !privacy || !!pending;
  function feedback(field: Field) {
    const message = pending === field ? (notice?.text ?? (field === "export" ? "Preparing export…" : "Saving…"))
      : notice?.field === field ? notice.text : "";
    return message ? <p className="privacy-account-status" role={notice?.failed ? "alert" : "status"}>{message}</p> : null;
  }

  if (signedIn && !privacy) return <>
    <PrivacyCard title="Account privacy">
      {unavailable ? <>
        <p role="alert">We couldn’t confirm your saved settings. Check them before making more changes.</p>
        <button type="button" className="secondary" onClick={() => void refresh()}>Retry</button>
      </> : <p role="status">Checking account privacy settings…</p>}
    </PrivacyCard>
    <PrivacyCard title="Your data"><CookiePreferences /></PrivacyCard>
  </>;

  return <>
    <PrivacyCard title="Profile visibility">
      <div className="privacy-row">
        <div>
          <h3 id="privacy-visibility">Visibility</h3>
          <p>Public profiles show your account display name in profile search. Private profiles are hidden. Project visibility is managed in each project.</p>
        </div>
        <div className="privacy-segments" role="group" aria-labelledby="privacy-visibility">
          {(["public", "private"] as const).map((visibility) => <button key={visibility} type="button"
            aria-pressed={current.visibility === visibility} disabled={disabled}
            onClick={() => void run("visibility", visibility)}>{visibility === "public" ? "Public" : "Private"}</button>)}
        </div>
      </div>
      {!pending && current.visibility === "public" && current.profileId && <div className="privacy-links">
        <Link href={`/people/${current.profileId}`} prefetch={false}>View your public profile</Link>
        <Link href="/people">Search public profiles</Link>
      </div>}
      {feedback("visibility")}
      {!signedIn && <p className="privacy-account-status"><Link href="/login?next=/settings/privacy">Sign in</Link> to manage your account preferences.</p>}
    </PrivacyCard>

    <PrivacyCard title="AI training & data use">
      <SettingSwitch label="Opt out of training" checked={current.trainingOptOut}
        description="This saves your preference. Ask Support how it applies to your data."
        onChange={!disabled ? (checked) => void run("trainingOptOut", checked) : undefined} />
      {feedback("trainingOptOut")}
      <p className="privacy-account-status"><Link href="/settings/support">Contact Support</Link> about training or deletion requests.</p>
    </PrivacyCard>

    <PrivacyCard title="Data retention" description="These are preferred retention periods. Saving them does not automatically delete data. Contact Support to request deletion.">
      <div className="privacy-row privacy-retention-row">
        <div>
          <h3>Chat history</h3>
          <p id="privacy-chat-detail">Preferred retention period for prompts, responses, and attachments in your AI builder conversations.</p>
        </div>
        <AppSelect label="Chat history" value={current.chatRetention} options={retentionOptions}
          onChange={(value) => void run("chatRetention", value)} disabled={disabled} describedBy="privacy-chat-detail" withinWorkspace />
      </div>
      {feedback("chatRetention")}
      <div className="privacy-row privacy-retention-row">
        <div>
          <h3>Code snapshots</h3>
          <p id="privacy-snapshots-detail">Preferred retention period for project code snapshots used in the builder’s version history and rollback.</p>
        </div>
        <AppSelect label="Code snapshots" value={current.snapshotRetention} options={retentionOptions}
          onChange={(value) => void run("snapshotRetention", value)} disabled={disabled} describedBy="privacy-snapshots-detail" withinWorkspace />
      </div>
      {feedback("snapshotRetention")}
    </PrivacyCard>

    <PrivacyCard title="Your data" description="Get a copy of your Usebydev account records and review your cookie preferences.">
      <div className="privacy-row">
        <div>
          <h3>Export account data</h3>
          <p>Request a JSON export of your account, settings, activity, and support conversations.</p>
        </div>
        <button className="secondary" type="button" disabled={disabled}
          onClick={() => void run("export")}>
          {current.exportRequestedAt ? "Download export" : "Request export"}
        </button>
      </div>
      <CookiePreferences />
      {feedback("export")}
    </PrivacyCard>
  </>;
}

export default function PrivacySettings({ projects, onProjectsRestored }: {
  projects: Project[] | undefined;
  onProjectsRestored: (projects: Project[]) => void;
}) {
  const session = useAccountSession();
  const userId = session.data?.user.id;
  const [blocked, setBlocked] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const expire = useCallback(() => setBlocked(true), []);

  async function retry() {
    setRetrying(true);
    try {
      await session.refetch();
      setBlocked(false);
    } catch {
      setBlocked(true);
    } finally {
      setRetrying(false);
    }
  }

  const failed = session.error || blocked;
  return <div className="privacy-settings">
    {failed ? <>
      <PrivacyCard title="Check your account">
        <p role="alert">We couldn’t confirm your current account. Check your sign-in before continuing.</p>
        <div className="privacy-links">
          <button className="secondary" type="button" disabled={retrying} onClick={() => void retry()}>Retry</button>
          <Link href="/login?next=/settings/privacy">Sign in</Link>
        </div>
      </PrivacyCard>
      <PrivacyCard title="Your data"><CookiePreferences /></PrivacyCard>
    </> : session.isPending && !userId ? <p role="status">Checking your sign-in…</p> : <>
      <AccountPrivacy key={userId ?? "guest"} account={userId} onExpired={expire} />
      <PrivacyCard title="Project backups" description="Save a copy of projects on this browser or add projects from a backup file.">
        {projects && <ProjectBackupControls key={userId ?? "guest"} projectCount={projects.length} onProjectsRestored={onProjectsRestored} />}
      </PrivacyCard>
    </>}
  </div>;
}
