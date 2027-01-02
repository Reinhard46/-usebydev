import Link from "next/link";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronRight, Copy, Ellipsis, Eye, FolderInput, Globe, Pencil, RotateCcw, Star, Trash2 } from "lucide-react";
import { projectPlatforms, type Project } from "./project-data";
import ProjectThumbnail from "./project-thumbnail";

export const labels = {
  preview: "Quick preview",
  rename: "Rename project",
  copy: "Duplicate project",
  delete: "Delete permanently",
  folder: "Move to folder",
};
export type Change = { project: Project; action: keyof typeof labels };
export type Patch = Pick<Project, "favorite" | "trashed">;

export function publishedPath(project: Project) {
  return project.publishedSite && /^[a-f0-9]{32}$/.test(project.publishedSite)
    ? "/published/" + project.publishedSite
    : "";
}

export function status(p: Project) {
  if (p.trashed) return "In Trash";
  if (p.awaitingBuild) return "Build pending";
  if (publishedPath(p)) return p.unpublishedEdits ? "Unpublished edits" : "Published";
  return "Draft";
}

export const types = (p: Project) => projectPlatforms(p).map(t => t.name).join(", ");

function lastEdited(time: number, now: number) {
  const minutes = Math.max(0, Math.floor((now - time) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return minutes + "m ago";
  if (minutes < 1440) return Math.floor(minutes / 60) + "h ago";
  const days = Math.floor(minutes / 1440);
  return days === 1 ? "1 day ago" : days + " days ago";
}

type TimedProject = { project: Project; now: number };

function Edited({ project, now }: TimedProject) {
  const edited = project.editedAt;
  if (!edited || !Number.isFinite(edited) || Math.abs(edited) > 8.64e15) return null;
  const date = new Date(edited);
  return <time dateTime={date.toISOString()} title={date.toLocaleString()}>{lastEdited(edited, now)}</time>;
}

export function RecentProject({ project, now }: TimedProject) {
  return <Link className="recent-project" href={"/projects/" + encodeURIComponent(project.id)}
    prefetch={false} aria-label={"Open " + project.name}>
    <ProjectThumbnail project={project} />
    <span>
      <strong title={project.name}>{project.name}</strong>
      <Edited project={project} now={now} />
    </span>
    <ChevronRight size={16} aria-hidden />
  </Link>;
}

type Actions = {
  project: Project;
  edit: (change: Change) => void;
  change: (project: Project, patch: Patch) => void;
};

function ProjectActions({ project, edit, change }: Actions) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  function close() {
    trigger.current?.focus({ preventScroll: true });
    setOpen(false);
  }

  useLayoutEffect(() => {
    const menu = panel.current;
    const button = trigger.current;
    if (!open || !menu || !button) return;
    const viewport = button.closest("main")!;
    function position() {
      const anchor = button!.getBoundingClientRect();
      const bounds = viewport.getBoundingClientRect();
      if (anchor.bottom < bounds.top || anchor.top > bounds.bottom) {
        setOpen(false);
        return;
      }
      const above = anchor.top - bounds.top - 12;
      const below = bounds.bottom - anchor.bottom - 12;
      const up = below < menu!.scrollHeight + 2 && above > below;
      menu!.style.maxHeight = Math.max(0, up ? above : below) + "px";
      menu!.style.top = (up ? anchor.top - menu!.offsetHeight - 5 : anchor.bottom + 5) + "px";
      menu!.style.left = Math.max(bounds.left + 6, anchor.right - menu!.offsetWidth) + "px";
    }
    function dismiss(event: Event) {
      const target = event.target as Node;
      if (!menu!.contains(target) && !button!.contains(target)) setOpen(false);
    }
    position();
    menu.querySelector("button")?.focus({ preventScroll: true });
    viewport.addEventListener("scroll", position);
    window.addEventListener("resize", position);
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss);
    return () => {
      viewport.removeEventListener("scroll", position);
      window.removeEventListener("resize", position);
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  function choose(action: Change["action"]) {
    close();
    edit({ action, project });
  }

  if (project.trashed) return <div className="ub-card-tools trash-tools">
    <button type="button" onClick={() => change(project, { trashed: false })}>
      <RotateCcw size={15} /> Restore
    </button>
    <button type="button" aria-label={"Delete permanently " + project.name} onClick={() => choose("delete")}>
      <Trash2 size={15} /> Delete permanently
    </button>
  </div>;

  return <div className="ub-card-tools" onMouseDown={event => {
    // WebKit can focus the scroll area before a button click, dismissing the popover mid-click.
    if (open && event.button === 0 && (event.target as Element).closest("button, a")) event.preventDefault();
  }}>
    <button type="button" aria-pressed={!!project.favorite} aria-label={"Favorite " + project.name}
      title={project.favorite ? "Remove from favorites" : "Add to favorites"}
      onClick={() => { setOpen(false); change(project, { favorite: !project.favorite }); }}>
      <Star size={17} fill={project.favorite ? "currentColor" : "none"} />
    </button>
    <button type="button" ref={trigger} aria-label={"Actions for " + project.name} aria-expanded={open}
      aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}
      onKeyDown={event => {
        if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); }
        if (open && event.key === "Escape") { event.preventDefault(); close(); }
      }}>
      <Ellipsis size={18} />
    </button>
    {open && <div id={id} ref={panel} className="popover project-actions" role="group" aria-label="Project actions"
      onKeyDown={event => {
        if (event.key === "Escape") { event.preventDefault(); close(); return; }
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button, a"));
        const index = controls.indexOf(event.target as HTMLElement);
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          controls[(index + (event.key === "ArrowDown" ? 1 : -1) + controls.length) % controls.length]?.focus();
        }
      }}>
      <button type="button" onClick={() => choose("preview")}><Eye size={16} />Quick preview</button>
      <button type="button" onClick={() => choose("rename")}><Pencil size={16} />Rename</button>
      <button type="button" onClick={() => choose("folder")}><FolderInput size={16} />Move to folder</button>
      <button type="button" onClick={() => choose("copy")}><Copy size={16} />Duplicate</button>
      {publishedPath(project) && <a href={publishedPath(project)}><Globe size={16} />View website</a>}
      <button type="button" onClick={() => { close(); change(project, { trashed: true }); }}>
        <Trash2 size={16} />Move to Trash
      </button>
    </div>}
  </div>;
}

export function PublishedLink({ project }: { project: Project }) {
  const url = publishedPath(project);
  const [message, setMessage] = useState("");
  const request = useRef(0);
  if (!url || project.trashed) return null;
  return <div className="ub-public-link">
    <a href={url}><Globe size={14} />View website</a>
    <button type="button" onClick={async event => {
      const button = event.currentTarget;
      const field = button.parentElement!.querySelector("input")!;
      const attempt = ++request.current;
      try {
        await navigator.clipboard.writeText(field.value);
        if (request.current === attempt) setMessage("Copied");
      } catch {
        if (request.current !== attempt || !field.isConnected) return;
        if (document.activeElement === button) field.select();
        setMessage("Copy manually");
      }
    }}>Copy link</button>
    <span role="status">{message}</span>
    <input aria-label={"Published URL for " + project.name} readOnly value={window.location.origin + url}
      onFocus={event => event.currentTarget.select()} />
  </div>;
}

export default function ProjectCard({ project, edit, change, published, now }: Actions & {
  published: boolean;
  now: number;
}) {
  const state = status(project);
  const body = <>
    <ProjectThumbnail project={project} />
    <span className="project-name">
      <strong title={project.name}>{project.name}</strong>
      <small>{types(project)}</small>
    </span>
    <span className="project-meta">
      <span className="project-status" data-status={state}>{state}</span>
      <Edited project={project} now={now} />
      {project.folder && <span className="project-folder" title={project.folder}>{project.folder}</span>}
    </span>
  </>;

  return <article className="project-card">
    {project.trashed ? <div className="card-content">{body}</div> :
      <Link className="card-content" href={"/projects/" + encodeURIComponent(project.id)} prefetch={false}
        aria-label={"Open " + project.name}>{body}</Link>}
    <ProjectActions project={project} change={change} edit={edit} />
    {published && <PublishedLink project={project} />}
  </article>;
}
