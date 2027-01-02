import { useEffect, useLayoutEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownWideNarrow, ArrowRight, FolderPlus, LayoutGrid, List, Plus, Trash2, Undo2, X } from "lucide-react";
import type { Project } from "./project-data";
import ProjectCard, { RecentProject, labels, PublishedLink, publishedPath, status, types, type Change, type Patch } from "./project-card";
import { ProjectSearch, focusProjectSearch, type ProjectFilter } from "./project-search";
import ProjectThumbnail from "./project-thumbnail";
import { useProjectStorage } from "./project-scope";
import { starters } from "./starters";
import { BenchDialog } from "./bench-dialog";
import AppSelect from "../ui/app-select";
import { ProjectFilters, type ListingOptions } from "./project-filters";
import "./library.css";

const tabs = ["My projects", "Recent", "Favorites"] as const;
export type Shelf = (typeof tabs)[number] | "Published websites" | "Trash";
export function isLibraryShelf(shelf: Shelf) {
  return shelf !== "Published websites" && shelf !== "Trash";
}

export function Starters({ pick, busy }: { pick: (brief: string) => void; busy: boolean }) {
  return (
    <div className="ub-starters" id="ub-templates" aria-label="Starter prompts">
      {starters.map(([name, Icon, brief]) => (
        <button key={name} className="secondary" type="button" disabled={busy} onClick={() => pick(brief)}>
          <Icon size={15} />
          {name}
        </button>
      ))}
    </div>
  );
}

const empty = {
  "My projects": "Choose New project to create your first project.",
  Recent: "Your three most recently edited projects will appear here.",
  Favorites: "Star a project to keep it here.",
  Trash: "Trash is empty.",
  "Published websites": "When you publish a website from this browser, its link will appear here.",
};

export const defaultListing: ListingOptions = { folder: "", sort: "edited", state: "" };

export function projectListing(projects: Project[], shelf: Shelf, query: string, options: typeof defaultListing) {
  let list = projects.filter(p => {
    if (shelf === "Trash") return !!p.trashed;
    if (p.trashed) return false;
    if (shelf === "Favorites") return !!p.favorite;
    if (shelf === "Published websites") return !!publishedPath(p);
    return true;
  });
  const newest = (a: Project, b: Project) => (b.editedAt ?? 0) - (a.editedAt ?? 0);
  if (shelf === "Recent") list = list.sort(newest).slice(0, 3);
  const folders = [...new Set(projects.map(p => p.folder).filter((f): f is string => typeof f === "string" && !!f))];
  const active = options.folder;
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const candidates = list.filter(p => {
    if (!words.length) return true;
    const haystack = [p.name, p.folder, p.prompt, status(p), types(p)].join(" ").toLowerCase();
    return words.every(word => haystack.includes(word));
  });
  const shown = candidates.filter(p => (!active || p.folder === active) &&
    (!options.state || status(p) === options.state)).sort((a, b) =>
    options.sort === "name" ? a.name.localeCompare(b.name) : newest(a, b) * (options.sort === "oldest" ? -1 : 1),
  );
  return { active, folders, shown, candidates, options };
}

function readFolders(key: string) {
  const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
  if (!Array.isArray(saved)) throw Error();
  return saved.filter((name): name is string => typeof name === "string" && !!name && name.length <= 60);
}

function useProjectTime() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function RecentProjects({ projects, viewAll }: { projects: Project[]; viewAll: () => void }) {
  const now = useProjectTime();
  return <div className="recent-projects">
    <div className="projects-heading">
      <h2>Recent projects</h2>
      <button type="button" className="view-all" onClick={viewAll}>View all <ArrowRight size={16} /></button>
    </div>
    <div className="recent-grid">
      {projects.map(project => <RecentProject key={project.id} project={project} now={now} />)}
    </div>
  </div>;
}

export function Library({
  update, shelf, listing, changeListing, filterBy, selectTab, create, busy, mobile,
}: {
  mobile: boolean;
  filterBy: ProjectFilter;
  listing: ReturnType<typeof projectListing>;
  changeListing: (next: typeof defaultListing) => void;
  update: (next: Project[]) => void;
  shelf: Shelf;
  selectTab: (next: Shelf) => void;
  create: () => void;
  busy: boolean;
}) {
  const { query } = filterBy;
  const { active, shown, options } = listing;
  const { sort, state } = options;
  const [compact, layout] = useState(false);
  const [feedback, note] = useState("");
  const [moved, setMoved] = useState<Pick<Project, "id" | "name">>();
  const [undoFailed, setUndoFailed] = useState(false);
  const [paused, setPaused] = useState(false);
  const [edit, setEdit] = useState<Change>();
  const [creating, setCreating] = useState(false);
  const [problem, setProblem] = useState("");
  const [extraFolders, setExtraFolders] = useState<string[]>([]);
  const now = useProjectTime();
  const store = useProjectStorage();
  const layoutKey = store.projectStorageKey + ".library-list";
  const folderKey = store.projectStorageKey + ".library-folders";
  const library = isLibraryShelf(shelf);
  const folders = [...new Set([...listing.folders, ...extraFolders, active].filter(Boolean))].sort();
  useLayoutEffect(() => note(""), [query, shelf, active, state]);
  useLayoutEffect(() => { setMoved(undefined); }, [shelf]);
  useEffect(() => {
    if (!moved || paused || undoFailed) return;
    const timer = window.setTimeout(() => setMoved(undefined), 10000);
    return () => window.clearTimeout(timer);
  }, [moved, paused, undoFailed]);
  useLayoutEffect(() => {
    function load() {
      try {
        layout(localStorage.getItem(layoutKey) === "list");
        setExtraFolders(readFolders(folderKey));
      } catch {}
    }
    load();
    const sync = (event: StorageEvent) => {
      if (event.key === folderKey || event.key === layoutKey || !event.key) load();
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [layoutKey, folderKey]);

  function returnFocus() {
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      const destination = document.querySelector<HTMLElement>(".ub-tabs [aria-pressed=true]");
      if (destination) destination.focus({ preventScroll: true });
      else if (!focusProjectSearch()) document.querySelector<HTMLElement>("main.build")?.focus({ preventScroll: true });
    });
  }

  function change(p: Project, patch: Patch) {
    try {
      update(store.organize(p.id, patch));
      if (patch.trashed) {
        setMoved({ id: p.id, name: p.name });
        setUndoFailed(false);
        setPaused(false);
      }
      note(patch.trashed === false ? "Project restored." : "");
      returnFocus();
    } catch {
      note("Could not save. Check available browser storage and try again.");
    }
  }

  function undo() {
    if (!moved) return;
    try {
      // Patch only the trash flag on the latest stored copy, preserving any other edits.
      update(store.organize(moved.id, { trashed: false }));
      setMoved(undefined);
      note("Project restored.");
      returnFocus();
    } catch {
      setUndoFailed(true);
    }
  }

  function close() {
    setProblem("");
    setCreating(false);
    setEdit(undefined);
    returnFocus();
  }

  function save(value: string) {
    const name = value.trim();
    try {
      if (creating) {
        if (!name) return setProblem("Enter a folder name.");
        const saved = readFolders(folderKey);
        if ([...folders, ...saved].some(f => f.toLowerCase() === name.toLowerCase()))
          return setProblem("This folder already exists.");
        if (!store.projectStorageKey) throw Error();
        const next = [...saved, name];
        localStorage.setItem(folderKey, JSON.stringify(next));
        setExtraFolders(next);
        note("Folder created. Choose Move to folder from a project’s menu.");
        close();
        return;
      }
      if (!edit || edit.action === "preview") return;
      const { project, action } = edit;
      if (!name && (action === "rename" || action === "copy")) return setProblem("Enter a project name.");
      const next = action === "folder"
        ? store.organize(project.id, { folder: name || undefined })
        : store.manageProject(project, action, name);
      update(next);
      note(action === "copy" ? "Independent copy saved in My projects." :
        action === "delete" ? "Project deleted from this browser." : "Project updated.");
      close();
    } catch (error) {
      setProblem(creating || error instanceof DOMException
        ? "Could not save. Check browser storage and try again."
        : "Project unavailable or changed. Reopen it and retry.");
    }
  }

  const newFolder = () => setCreating(true);
  const message = !shown.length
    ? query.trim() || state ? "No matching projects." : active ? "No projects in this folder." : empty[shelf]
    : query.trim() ? shown.length + (shown.length === 1 ? " result" : " results") : "";
  const folderName = creating || edit?.action === "folder";
  return <>
    <div className="projects-heading">
      <h2>{library ? "My projects" : shelf}<span className="project-count">{shown.length}</span></h2>
      {library && <div className="shelf-actions">
        <button type="button" className="secondary new-folder" onClick={newFolder}><FolderPlus size={16} />New folder</button>
        <button type="button" className="secondary new-project" disabled={busy} onClick={create}><Plus size={16} />New project</button>
      </div>}
    </div>
    <div className="ub-library-filter">
      <ProjectSearch {...filterBy} placeholder={shelf === "Published websites" ? "Search published" : "Search " + (shelf === "My projects" ? "projects" : shelf.toLowerCase())} />
      {library && <div className="ub-tabs" role="group" aria-label="Project filters">
        {tabs.map(tab => <button key={tab} type="button" aria-pressed={shelf === tab} onClick={() => selectTab(tab)}>
          {tab === "My projects" ? "All projects" : tab}
        </button>)}
      </div>}
      <div className="ub-filters">
        <ProjectFilters options={options} change={changeListing} folders={folders}
          candidates={listing.candidates} mobile={mobile} library={library} newFolder={newFolder} />
        <AppSelect label="Sort projects" value={sort} withinWorkspace
          options={[
            { value: "edited", label: "Last edited", prefix: <ArrowDownWideNarrow size={15} /> },
            { value: "oldest", label: "Oldest first" },
            { value: "name", label: "Name A–Z" },
          ]}
          onChange={value => changeListing({ ...options, sort: value })}
        />
      </div>
      <div className="ub-views" role="group" aria-label="Project layout">
        {[LayoutGrid, List].map((Icon, i) => (
          <button key={i} type="button" aria-label={i ? "List view" : "Grid view"} aria-pressed={compact === !!i}
            onClick={() => {
              layout(!!i);
              try { localStorage.setItem(layoutKey, i ? "list" : "grid"); } catch {}
            }}>
            <Icon size={16} />
          </button>
        ))}
      </div>
    </div>
    <div className="ub-library-note">
      <span role="status">{feedback || message}</span>
      {!shown.length && active && query.trim() && <button type="button" onClick={() => {
        changeListing({ ...options, folder: "" });
        focusProjectSearch();
      }}>Search all folders</button>}
    </div>
    {moved && <div role="group" aria-label="Undo move to Trash" className="project-undo"
      onFocus={() => setPaused(true)}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false); }}
      onKeyDown={event => {
        if (event.key === "Escape") { event.preventDefault(); setMoved(undefined); returnFocus(); }
      }}>
      <Trash2 size={17} aria-hidden />
      <span role="status">{undoFailed ? "Could not restore. Check browser storage or open Trash." :
        <><strong title={moved.name}>{moved.name}</strong> moved to Trash</>}</span>
      <button type="button" onClick={undo}><Undo2 size={15} />{undoFailed ? "Retry" : "Undo"}</button>
      <button type="button" aria-label="Dismiss" onClick={() => { setMoved(undefined); returnFocus(); }}><X size={16} /></button>
    </div>}
    <div className="project-grid ub-library" data-list={compact || undefined}>
      {shown.map(project => <ProjectCard key={project.id} project={project}
        edit={setEdit} change={change} now={now} published={shelf === "Published websites"} />)}
    </div>
    {edit?.action === "preview" ? (
      <BenchDialog title={edit.project.name} close={close}>
        <div className="project-card quick-preview"><ProjectThumbnail project={edit.project} /></div>
        <PublishedLink project={edit.project} />
        <div className="bench-actions">
          <button type="button" onClick={close}>Close preview</button>
          <Link className="secondary new-project" href={"/projects/" + encodeURIComponent(edit.project.id)}>Open project</Link>
        </div>
      </BenchDialog>
    ) : (edit || creating) && (
      <BenchDialog title={edit ? labels[edit.action] : "New folder"} small close={close}>
        <form onSubmit={event => {
          event.preventDefault();
          save(String(new FormData(event.currentTarget).get("value") ?? ""));
        }}>
          {edit?.action === "delete" ? (
            <p>Delete “{edit.project.name}” from this browser? This cannot be undone. Published links, shared
              copies and separate backups will remain.</p>
          ) : (
            <label>
              {folderName ? "Folder name" : "Project name"}
              <input data-initial name="value" required={edit?.action !== "folder"} maxLength={folderName ? 60 : 120}
                defaultValue={!edit ? "" : edit.action === "folder" ? edit.project.folder :
                  edit.action === "copy" ? edit.project.name.slice(0, 113) + " (copy)" : edit.project.name} />
            </label>
          )}
          {edit?.action === "folder" && <>
            <p>Enter a new folder or leave blank to remove the project from its folder.</p>
            <div className="bench-actions">
              {folders.map(name => <button key={name} type="button" onClick={() => save(name)}>{name}</button>)}
            </div>
          </>}
          <p role="status">{problem}</p>
          <div className="bench-actions">
            <button type="button" onClick={close}>Cancel</button>
            <button className={edit?.action === "delete" ? "danger-tool" : "primary-tool"}>
              {creating ? "Create folder" : edit?.action === "delete" ? "Confirm deletion" : "Save"}
            </button>
          </div>
        </form>
      </BenchDialog>
    )}
  </>;
}
