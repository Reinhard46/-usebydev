"use client";

import { useEffect, useRef, useState } from "react";
import type { Project } from "../../build/project-data";
import { call, failure } from "../../studio/client";
import "../../build/shared-projects.css";
import { ChevronDown, KeyRound, Link2, UsersRound, X } from "lucide-react";
import { closeAnimatedPanel, useProjectPopover } from "./project-popover";

type ShareProps = { user: string | null; project: Project; blocked: boolean; onRevision: (version: number) => boolean };

export default function ProjectTeam({ anchor, onClose, onShare, ...share }: ShareProps & { anchor?: HTMLButtonElement; onClose: () => void; onShare: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useProjectPopover(dialog, anchor, true);

  function close() {
    closeAnimatedPanel(dialog.current, onClose);
  }

  return <dialog ref={dialog} className="project-tool-panel project-team-panel" data-attached="true" aria-labelledby="project-team-title" onCancel={(event) => {
    event.preventDefault();
    close();
  }} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <div className="project-tool-card">
      <header>
        <div className="project-share-heading">
          <span className="project-share-icon"><UsersRound size={20} aria-hidden="true" /></span>
          <div><h2 id="project-team-title">Team</h2><p>{share.project.teamCopy ? "Local working copy" : "Local project"}</p></div>
        </div>
        <button type="button" className="icon-button" aria-label="Close team" autoFocus onClick={close}><X size={18} aria-hidden="true" /></button>
      </header>
      <div className="project-tool-content project-team-content">
        <details className="project-share-permissions">
          <summary><KeyRound size={17} aria-hidden="true" />Your access &amp; permissions<ChevronDown size={16} aria-hidden="true" /></summary>
          <p>The project is saved in this browser. Website links give visitors access to the published page when they can reach its server.</p>
        </details>
        <section className="project-team-section" aria-labelledby="project-team-members">
          <h3 id="project-team-members">Project members</h3>
          <details className="project-team-member">
            <summary>
              <span className="project-team-avatar" aria-hidden="true">U</span>
              <span className="project-team-person"><strong>You</strong><small>Local editor</small></span>
              <span className="project-team-permissions">Permissions <ChevronDown size={14} aria-hidden="true" /></span>
            </summary>
            <ul><li>Edit the project and its conversation</li><li>Save and restore checkpoints</li><li>Publish the website preview</li></ul>
          </details>
        </section>
        {share.user && <TeamRevision key={share.user + share.project.id} {...share} />}
        <button type="button" className="secondary project-team-share" onClick={() => closeAnimatedPanel(dialog.current, onShare)}><Link2 size={16} aria-hidden="true" />Share website address</button>
      </div>
    </div>
  </dialog>;
}

function TeamRevision({ user, project, blocked, onRevision }: ShareProps) {
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [member, setMember] = useState("");
  const request = useRef<AbortController | null>(null);
  const link = project.teamCopy;
  const files = project.websiteCode;

  useEffect(() => {
    if (!user || !link) return;
    const controller = new AbortController();
    const { signal } = controller;
    call<{id:string;version:number;teammate:string}[]>(user,"teamCopies",{},signal).then(entries => {
      if (signal.aborted) return;
      const found = entries.find(entry => entry.id === link.id);
      if (!found || found.version !== link.version) {
        setMember("");
        setNote(found ? "A newer version is in Build → Shared projects." : "Sharing ended. You still have this local copy.");
      } else setMember(found.teammate);
    }).catch(error => { if (!signal.aborted) setNote(failure(error)); });
    return () => controller.abort();
  }, [user, link?.id, link?.version]);
  useEffect(() => () => request.current?.abort(), []);

  if (!user || !files) return null;

  async function submit() {
    if (request.current || blocked || !user || !files || (link && !member)) return;
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setBusy(true);
    setNote("Saving the shared copy…");
    try {
      const result = link
        ? await call<{version:number}>(user, "teamUpdate", { id: link.id, version: link.version, files }, signal)
        : await call<{version:number}>(user, "teamStart", { email, title: project.name, source: project.id, files }, signal);
      if (signal.aborted) return;
      if (link) {
        setNote(onRevision(result.version) ? "Shared revision saved." : "Saved online. Reopen the latest copy from Build → Shared projects.");
      } else {
        setEmail("");
        setNote("Shared. Both of you can open the copy from Build → Shared projects.");
      }
    } catch (error) {
      if (!signal.aborted) setNote(failure(error));
    } finally {
      if (!signal.aborted) setBusy(false);
      request.current = null;
    }
  }

  return <section className="team-revision">
    <strong>{link ? "Team revision " + link.version : "Share a working copy"}</strong>
    <p>{link ? "Send these saved website files to the shared project" + (member ? " with " + member : "") + "." :
      "You and your teammate can edit a separate copy. Both can see each other’s email, the project name and saved website files, including embedded images."}</p>
    <p>Review Code first. Chat and history stay private.</p>
    {!link && <input type="email" autoComplete="off" aria-label="Teammate email" placeholder="Teammate email" maxLength={254}
      value={email} onChange={event => { setEmail(event.target.value); setNote(""); }} disabled={busy} />}
    <button type="button" className="secondary" disabled={busy || blocked || (link ? !member : !email.trim())} onClick={submit}>
      {link ? "Submit revision" : "Share a copy"}
    </button>
    <p role="status">{blocked ? "Finish and save the current edit first." : note}</p>
  </section>;
}
