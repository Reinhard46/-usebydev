import { useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { Download, Upload } from "lucide-react";
import { downloadProjectBackup, restoreProjectBackup } from "./project-backup";
import type { Project } from "./project-data";

export default function ProjectBackupControls({ projectCount, onProjectsRestored }: {
  projectCount: number;
  onProjectsRestored: (projects: Project[]) => void;
}) {
  const backupFile = useRef<HTMLInputElement>(null);
  const [restoring, setRestoring] = useState(false);
  const [feedback, setFeedback] = useState("");

  function downloadBackup() {
    try {
      downloadProjectBackup();
      setFeedback("Project backup downloaded.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "The backup could not be downloaded.");
    }
  }

  async function restoreBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setRestoring(true);
    setFeedback("");
    try {
      const { projects, count, skipped } = await restoreProjectBackup(file);
      onProjectsRestored(projects);
      setFeedback(`${count} ${count === 1 ? "project" : "projects"} restored.${skipped ? ` ${skipped} already saved.` : ""}`);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "The backup could not be restored.");
    } finally {
      setRestoring(false);
    }
  }

  return <>
    {projectCount === 0 && <p className="project-empty">No projects saved in this browser. <button type="button" disabled={restoring}
      onClick={() => backupFile.current?.click()}>Restore a project backup</button>.</p>}
    <details className="project-backup-controls">
      <summary className="secondary">Project backups</summary>
      <div className="project-backup-actions">
        <button type="button" className="secondary" disabled={projectCount === 0} onClick={downloadBackup}><Download size={16} aria-hidden="true" />Download backup</button>
        <button type="button" className="secondary" disabled={restoring} onClick={() => backupFile.current?.click()}><Upload size={16} aria-hidden="true" />{restoring ? "Restoring…" : "Restore backup"}</button>
      </div>
    </details>
    <input ref={backupFile} type="file" aria-label="Project backup file" accept=".json,application/json" hidden onChange={(event) => void restoreBackup(event)} />
    {feedback && <p className="project-empty" role="status">{feedback}</p>}
  </>;
}
