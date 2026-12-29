"use client";

import { useRef, useState } from "react";
import type { RefObject } from "react";
import { History, Plus, ShieldCheck, Trash2 } from "lucide-react";
import WebsiteFrame from "../website-frame";
import { BackupChoice } from "../../build/save-status";
import ProjectThumbnail from "../../build/project-thumbnail";
import type { Project, ProjectCheckpoint } from "../../build/project-data";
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
  "before-code": "Before file changes",
  "before-clear": "Before clearing conversation",
};

export default function RestorePoints({ project, storageKey, onPreview, anchor, name, platforms, checkpoints, onSave, onRestore, onDelete, onClose }: {
  anchor: RefObject<HTMLElement | null>;
  project: Project;
  storageKey?: string | null;
  onPreview: (point:ProjectCheckpoint)=>void;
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
  const [expanded,setExpanded]=useState<ProjectCheckpoint>();
  const backTo=useRef<string>("");
  const [feedback, setFeedback] = useState("");
  const [deleting, setDeleting] = useState<string>();
  const saveButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);

  if(expanded?.websiteCode){
    const back=()=>{
      setExpanded(undefined);
      requestAnimationFrame(()=>document.getElementById(backTo.current)?.focus({preventScroll:true}));
    };
    return <WorkspaceDrawer anchor={anchor} extendToBottom title="Saved preview" icon={<History size={20}/>} onClose={back}
      subtitle={<p>{checkpointDate.format(new Date(expanded.createdAt))}</p>}
      footer={<div className="ub-actions">
        <button className="secondary" type="button" onClick={back}>Back to history</button>
        <button className="secondary ub-primary" type="button" onClick={()=>{setFeedback(onRestore(expanded.id));back();}}>Restore version</button>
      </div>}>
      <div className="ub-saved-preview"><WebsiteFrame files={expanded.websiteCode} mobile section="" preventOverscroll/></div>
    </WorkspaceDrawer>;
  }

  return <WorkspaceDrawer anchor={anchor} extendToBottom title="Version history" icon={<History size={20} />} onClose={onClose} subtitle={<><p>{name}{platforms && ` · ${platforms}`}</p><p>{checkpoints.length} {checkpoints.length === 1 ? "checkpoint" : "checkpoints"}</p></>} footer={<>
      <p className="workspace-drawer-note"><ShieldCheck size={17} aria-hidden="true" />Restoring creates a safety copy first. Chat-only versions keep the current files.</p>
      {storageKey && <BackupChoice storageKey={storageKey}/>}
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
        <p>{turns} {turns === 1 ? "message" : "messages"} · {checked} checked · {point.websiteCode === undefined ? "Chat only" : "Project version"}</p>
        {point.websiteCode && <button type="button" className="ub-version" id={"preview-"+point.id} onClick={event=>{
            if(window.matchMedia("(max-width: 840px)").matches){
              backTo.current=event.currentTarget.id;
              setExpanded(point);
              return;
            }
            onPreview(point);setFeedback("Viewing a saved version. Close history to return to the current project.");}}>
          <ProjectThumbnail project={{...project,websiteCode:point.websiteCode,workspace:point.workspace,prompt:point.prompt}}/><span>Preview version</span>
        </button>}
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
