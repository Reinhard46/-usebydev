"use client";

import { useRef } from "react";
import { ChevronDown, KeyRound, Link2, UsersRound, X } from "lucide-react";
import { closeAnimatedPanel, useProjectPopover } from "./project-popover";

export default function ProjectTeam({ anchor, onClose, onShare }: { anchor?: HTMLButtonElement; onClose: () => void; onShare: () => void }) {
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
          <div><h2 id="project-team-title">Team</h2><p>Local project</p></div>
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
        <button type="button" className="secondary project-team-share" onClick={() => closeAnimatedPanel(dialog.current, onShare)}><Link2 size={16} aria-hidden="true" />Share website address</button>
      </div>
    </div>
  </dialog>;
}
