import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { Download, Upload } from "lucide-react";
import {
  copyOlderProjects, downloadProjectBackup, downloadRecoveryCopy, inspectProjects, legacyProjects, readProjectBackup,
} from "./project-backup";
import { useProjectStorage } from "./project-scope";
import { useSettingsTarget } from "../settings/use-settings-target";
import { legacyProjectKey } from "./project-storage";
import type { Project } from "./project-data";

const AccountCopies = dynamic(() => import("./account-copies"), {
  loading: () => <p className="project-empty" role="status">Loading account backups…</p>,
});

export default function ProjectBackupControls({ projectCount, onProjectsRestored }: {
  projectCount: number;
  onProjectsRestored: (projects: Project[]) => void;
}) {
  const store = useProjectStorage();
  const [showAccount, setShowAccount] = useState(false);
  const backupFile = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [hasOlder, setHasOlder] = useState(false);
  const [review, setReview] = useState<ReturnType<typeof legacyProjects>>();
  const [selected, setSelected] = useState<string[]>([]);
  const [health, setHealth] = useState<{ unreadable: boolean; damaged: number; valid: number; writable: boolean }>();
  useSettingsTarget("backups", !!store.projectStorageKey);

  useEffect(() => {
    active.current = true;
    function inspect() {
      const saved = store.loadProjects();
      const checked = inspectProjects(saved.projects);
      setHealth({
        unreadable: !saved.persisted && !saved.damaged, writable: saved.persisted,
        damaged: saved.damaged + checked.damaged, valid: checked.projects.length,
      });
      try { setHasOlder(!!localStorage.getItem(legacyProjectKey)); }
      catch { setHasOlder(false); }
    }
    inspect();
    window.addEventListener("storage", inspect);
    return () => {
      active.current = false;
      window.removeEventListener("storage", inspect);
    };
  }, [store, projectCount]);

  async function run(task: () => void, file?: File) {
    if (busy || !store.projectStorageKey) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const projects = file && await readProjectBackup(file);
      const response = await fetch("/api/auth/get-session", { cache: "no-store" });
      const session = response.ok && await response.json();
      if (!active.current) return;
      if (!response.ok || (session === null ? null : session?.user?.id) !== store.userId) {
        setReview(undefined);
        throw new Error("Your account changed. Reload the page before continuing.");
      }
      if (projects) {
        const result = store.restoreProjects(projects);
        onProjectsRestored(result.projects);
        setFeedback(restored(result.count, result.skipped, result.invalidLinks));
      } else {
        task();
      }
    } catch (cause) {
      if (active.current) setError(cause instanceof Error && !(cause instanceof SyntaxError) && !(cause instanceof DOMException)
        ? cause.message : "The browser could not read or save this data. Your original projects are unchanged.");
    } finally {
      if (active.current) setBusy(false);
    }
  }

  function restored(count: number, skipped: number, invalidLinks: number) {
    const warning = invalidLinks ? ` Skipped invalid repository links (${invalidLinks}). You can add them in Source Control.` : "";
    return `${count} ${count === 1 ? "project" : "projects"} restored.${skipped ? ` ${skipped} already saved.` : ""}${warning}`;
  }

  function restoreBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) void run(() => {}, file);
  }

  function downloadBackup() {
    const { count, damaged } = downloadProjectBackup(store);
    setFeedback(damaged ? `Backed up ${count}. Skipped ${damaged} damaged projects. Your originals are unchanged.`
      : "Project backup downloaded.");
  }

  function copySelected() {
    const result = copyOlderProjects(store, new Set(selected));
    onProjectsRestored(result.projects);
    setSelected([]);
    setReview(undefined);
    setFeedback(restored(result.count, result.skipped, result.invalidLinks));
    if (!result.tracked) setError("The copy was saved, but the browser could not mark the originals as copied.");
  }

  if (!store.projectStorageKey) return <p role="alert">Check your account to manage project backups.</p>;
  const blocked = busy || !health?.writable;
  return <>
    {health?.unreadable ? <p role="alert">Saved projects could not be read. Your original data is unchanged.</p>
      : health && !health.damaged && projectCount === 0 && <p className="project-empty">No projects saved here. <button type="button" disabled={blocked}
        onClick={() => backupFile.current?.click()}>Restore a project backup</button>.</p>}
    {health && health.damaged > 0 && <p role="alert">Damaged projects found ({health.damaged}). Only valid projects will be backed up.</p>}
    {health && health.damaged > 0 && !health.writable && <p>To protect the original list, restore is paused on this browser.</p>}
    {health && (health.unreadable || health.damaged > 0) && <p>
      <button type="button" className="secondary" disabled={busy} onClick={() => void run(() => downloadRecoveryCopy(store))}>Download recovery copy</button>
      {" "}For manual recovery only. Keep this file private.
    </p>}
    <details id="project-backups" className="project-backup-controls" onToggle={event => {
      if (event.currentTarget.open && store.userId) setShowAccount(true);
    }}>
      <summary className="secondary">Project backups</summary>
      <p className="project-empty">{store.userId ? "Backups include this account’s projects on this browser."
        : "Guest projects are shared with other guests on this browser."} Keep backup files private.</p>
      <div className="project-backup-actions">
        <button type="button" className="secondary" disabled={busy || !health?.valid || health.unreadable}
          onClick={() => void run(downloadBackup)}><Download size={16} aria-hidden="true" />Download backup</button>
        <button type="button" className="secondary" disabled={blocked} onClick={() => backupFile.current?.click()}>
          <Upload size={16} aria-hidden="true" />Restore backup</button>
      </div>
      {showAccount && store.userId && <AccountCopies user={store.userId} onProjectsRestored={onProjectsRestored} />}
    </details>
    {hasOlder && !store.userId && <p className="project-empty">Sign in to review your older projects on this browser.</p>}
    {hasOlder && store.userId && <div className="project-empty">
      <p>Older projects on this browser have no recorded owner. Only copy your own. Originals stay on this browser.</p>
      <button className="secondary" type="button" disabled={blocked} aria-expanded={!!review} onClick={() => {
        setSelected([]);
        if (review) setReview(undefined);
        else void run(() => setReview(legacyProjects()));
      }}>{review ? "Close review" : "Review older projects"}</button>
      {review && <div>
        {review.damaged > 0 && <p role="alert">Skipped {review.damaged} unreadable projects. Originals are unchanged.</p>}
        {!review.projects.length ? <p>No more projects to copy.</p> : <>
          {review.projects.map(({ id, name }) => <label key={id} style={{ display: "block", overflowWrap: "anywhere", paddingBlock: "0.4rem" }}>
            <input type="checkbox" checked={selected.includes(id)} disabled={busy} onChange={e =>
              setSelected(e.target.checked ? [...selected, id] : selected.filter(v => v !== id))} /> {name}
          </label>)}
          <button className="secondary" type="button" disabled={blocked || !selected.length} onClick={() => void run(copySelected)}>Copy selected projects</button>
        </>}
      </div>}
    </div>}
    <input ref={backupFile} type="file" aria-label="Project backup file" accept=".json,application/json" hidden onChange={restoreBackup} />
    {error && <p className="project-empty" role="alert">{error}</p>}
    {feedback && <p className="project-empty" role="status">{feedback}</p>}
  </>;
}
