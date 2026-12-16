"use client";

import { useRef, useState } from "react";
import type { RefObject } from "react";
import { History, Plus, ShieldCheck, Trash2 } from "lucide-react";
import type { ProjectCheckpoint } from "../../build/project-data";
import { useWorkspaceRegion } from "../../settings/use-workspace-region";
import { workspaceDateFormatter } from "../../settings/workspace-region";
import WorkspaceDrawer from "./workspace-drawer";

const checkpointNames: Record<ProjectCheckpoint["kind"], string> = {
  initial: "Initial checkpoint",
  manual: "Manual checkpoint",
  chat: "Chat update",
  "before-build": "Before build",
  build: "Plan applied",
  "before-restore": "Undo checkpoint",
  "before-clear": "Before clearing conversation",
};

export default function RestorePoints({ anchor, name, platforms, checkpoints, onSave, onRestore, onDelete, onClose }: {
  anchor: RefObject<HTMLElement | null>;
  name: string;
  platforms: string;
  checkpoints: ProjectCheckpoint[];
  onSave: () => string;
  onRestore: (id: string) => string;
  onDelete: (id: string) => string;
  onClose: () => void;
}) {
  const { preferences } = useWorkspaceRegion();
  const checkpointDate = workspaceDateFormatter({ dateStyle: "short", timeStyle: "short" }, preferences);
  const [feedback, setFeedback] = useState("");
  const [deleting, setDeleting] = useState<string>();
  const saveButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);

  return <WorkspaceDrawer anchor={anchor} extendToBottom title="Restore points" icon={<History size={20} />} onClose={onClose} subtitle={<><p>{name}{platforms && ` · ${platforms}`}</p><p>{checkpoints.length} {checkpoints.length === 1 ? "checkpoint" : "checkpoints"}</p></>} footer={<>
    <p className="workspace-drawer-note"><ShieldCheck size={17} aria-hidden="true" />Restoring saves an undo checkpoint first.</p>
    {feedback && <p className="workspace-drawer-feedback" role="status">{feedback}</p>}
    <button ref={saveButton} type="button" className="secondary workspace-drawer-primary" onClick={() => { setDeleting(undefined); setFeedback(onSave()); }}><Plus size={16} aria-hidden="true" />Save checkpoint now</button>
  </>}>
    {checkpoints.length === 0 ? <p className="workspace-drawer-empty">No checkpoints yet. Save the current plan, chat, and build checklist to create one.</p> : <ul className="workspace-drawer-list" aria-label="Project checkpoints">
      {checkpoints.map((point) => {
        const label = checkpointNames[point.kind];
        const date = checkpointDate.format(new Date(point.createdAt));
        const turns = point.workspace.turns.length;
        const checked = point.workspace.completedSteps?.length ?? 0;
        return <li key={point.id} className="workspace-drawer-item">
          <div className="workspace-checkpoint-title"><History size={17} aria-hidden="true" /><div><h3>{label}</h3><time dateTime={point.createdAt}>{date}</time></div></div>
          <p>{turns} saved chat {turns === 1 ? "turn" : "turns"} · {checked} checked off</p>
          {deleting === point.id ? <div className="workspace-drawer-confirm">
            <p>Delete this checkpoint?</p>
            <div className="workspace-drawer-actions">
              <button ref={cancelButton} type="button" className="secondary" onClick={() => { setDeleting(undefined); requestAnimationFrame(() => document.getElementById(`remove-${point.id}`)?.focus()); }}>Cancel</button>
              <button type="button" className="secondary workspace-drawer-danger" onClick={() => { setFeedback(onDelete(point.id)); setDeleting(undefined); saveButton.current?.focus(); }}>Delete</button>
            </div>
          </div> : <div className="workspace-drawer-actions">
            <button id={`remove-${point.id}`} type="button" className="icon-button workspace-drawer-delete" aria-label={`Delete ${label.toLowerCase()} from ${date}`} title="Delete checkpoint" onClick={() => { setDeleting(point.id); requestAnimationFrame(() => cancelButton.current?.focus()); }}><Trash2 size={16} aria-hidden="true" /></button>
            <button type="button" className="secondary workspace-restore-action" aria-label={`Restore ${label.toLowerCase()} from ${date}`} onClick={() => setFeedback(onRestore(point.id))}><History size={16} aria-hidden="true" />Restore</button>
          </div>}
        </li>;
      })}
    </ul>}
  </WorkspaceDrawer>;
}
