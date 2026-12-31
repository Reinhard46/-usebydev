"use client";

import { useEffect, useRef, useState } from "react";
import { UsersRound, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { call, failure } from "../studio/client";
import { parseWebsiteFiles } from "../projects/website-code-data";
import { ensureProjectWorkspace } from "./project-workspace";
import type { Project, ProjectStore } from "./project-data";
import "./shared-projects.css";

type Shared = {
  id: string;
  title: string;
  teammate: string;
  version: number;
  owned: number;
};

export function SharedProjects({ store, update, disabled, trigger }: {
  trigger?: React.Ref<HTMLButtonElement>; store: ProjectStore; update: (projects: Project[]) => void; disabled: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const [copies, setCopies] = useState<Shared[]>([]);
  const [confirm, setConfirm] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  useEffect(() => () => { request.current?.abort(); }, []);

  const user = store.userId;
  if (!user) return null;

  function reset() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setConfirm("");
    setNote("");
    setCopies([]);
  }

  async function perform(action: "teamCopies" | "teamEnd" | "teamCopy", item?: Shared) {
    if (!user || request.current || !dialog.current?.open) return;
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setBusy(true);
    setNote(action === "teamCopy" ? "Opening a local copy…" : action === "teamEnd" ? "Ending sharing…" : "Checking shared projects…");
    try {
      if (action === "teamCopies") {
        const entries = await call<Shared[]>(user, action, {}, signal);
        if (signal.aborted) return;
        setCopies(entries);
        setConfirm("");
        setNote(entries.length ? "" : "Use Team in a project to share a working copy.");
      } else if (item && action === "teamEnd") {
        await call(user, action, { id: item.id }, signal);
        if (signal.aborted) return;
        setCopies(previous => previous.filter(copy => copy.id !== item.id));
        setConfirm("");
        setNote("Sharing ended. Local copies are unchanged.");
      } else if (item) {
        const copy = await call<Shared & { files: unknown }>(user, action, { id: item.id }, signal);
        if (signal.aborted) return;
        const files = parseWebsiteFiles(copy.files);
        if (!files || copy.id !== item.id || copy.version !== item.version) {
          setNote("This version has changed or is unavailable. Refresh the list first.");
          return;
        }
        const brief = "Review the shared website and describe your changes.";
        const project = ensureProjectWorkspace({
          id: crypto.randomUUID(), name: copy.title + " · team v" + copy.version,
          teamCopy: { id: copy.id, version: copy.version }, target: "web", targets: ["web"],
          prompt: brief, websiteCode: files,
        }, { question: brief, brief, revision: 0, sections: [] }, [], store.projectStorageKey);
        const saved = store.saveProject(project, { create: true });
        update(saved.projects);
        if (!saved.persisted) {
          setNote("Browser storage is full. Check My projects for your temporary copy.");
          return;
        }
        dialog.current?.close();
        router.push("/projects/" + project.id);
      }
    } catch (error) {
      if (!signal.aborted) setNote(failure(error));
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  return <>
    <button ref={trigger} type="button" className="secondary shared-open" disabled={disabled} aria-haspopup="dialog"
      aria-label="Shared projects" title="Shared projects" onClick={() => {
        dialog.current?.showModal();
        void perform("teamCopies");
      }}><UsersRound size={16} /><span>Shared projects</span></button>
    <dialog ref={dialog} onClose={reset} className="shared-list" aria-label="Shared projects">
      <header><strong>Shared projects</strong>
        <button type="button" className="secondary" disabled={busy} onClick={() => void perform("teamCopies")}>Refresh</button>
        <button type="button" className="icon-button" aria-label="Close shared projects" onClick={() => dialog.current?.close()}><X size={18} /></button>
      </header>
      <p>Open a new local copy to review or edit it. Submit your changes from Team when ready.</p>
      <p role="status">{note}</p>
      <div className="shared-items">
        {copies.map(item => <section key={item.id}>
          <strong>{item.title} · v{item.version}</strong>
          <p>{item.owned ? "Shared with " : "Shared by "}{item.teammate}</p>
          {confirm === item.id ? <>
            <p>This removes the shared copy for both people. Each person keeps any local copies.</p>
            <button type="button" className="secondary" disabled={busy} onClick={() => setConfirm("")}>Cancel</button>
            <button type="button" className="secondary" disabled={busy} onClick={() => void perform("teamEnd",item)}>Confirm removal</button>
          </> : <>
            <button type="button" className="secondary" disabled={busy} onClick={() => void perform("teamCopy",item)}>Open a copy</button>
            <button type="button" className="secondary" disabled={busy} onClick={() => setConfirm(item.id)}>End sharing</button>
          </>}
        </section>)}
      </div>
    </dialog>
  </>;
}
