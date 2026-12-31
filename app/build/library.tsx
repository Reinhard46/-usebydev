import { useLayoutEffect, useState } from "react";
import Link from "next/link";
import { Copy, Folder, Globe, LayoutGrid, List, Pencil, RotateCcw, Star, Trash2 } from "lucide-react";
import type { Project } from "./project-data";
import { projectPlatforms } from "./project-data";
import { ProjectSearch, focusProjectSearch, type ProjectFilter } from "./project-search";
import ProjectThumbnail from "./project-thumbnail";
import { useProjectStorage } from "./project-scope";
import { starters } from "./starters";
import { BenchDialog } from "./bench-dialog";
import AppSelect from "../ui/app-select";
import "./library.css";

export type Shelf = "My projects" | "Favorites" | "Published websites" | "Trash";
export function publishedPath(project: Project) {
  return project.publishedSite && /^[a-f0-9]{32}$/.test(project.publishedSite)
    ? "/published/" + project.publishedSite
    : "";
}
export function inShelf(project: Project, shelf: Shelf) {
  return shelf === "Trash"
    ? !!project.trashed
    : !project.trashed &&
        (shelf === "Favorites"
          ? !!project.favorite
          : shelf === "Published websites"
            ? !!publishedPath(project)
            : true);
}
export function Starters({ pick, busy }: { pick: (brief: string) => void; busy: boolean }) {
  return (
    <div className="ub-starters" id="ub-templates" aria-label="Starter prompts">
      {starters.map(([name, Icon, brief]) => (
        <button key={name} className="secondary" type="button" disabled={busy} onClick={() => pick(brief)}>
          <Icon size={16} />
          {name}
        </button>
      ))}
    </div>
  );
}

type Change = { project: Project; action: "rename" | "copy" | "delete" | "folder" };
const labels = {
  rename: "Rename project",
  copy: "Duplicate project",
  delete: "Delete permanently",
  folder: "Move to folder",
};
const empty = {
  "My projects": "Choose New project to create your first project.",
  Favorites: "Star a project to keep it here.",
  Trash: "Trash is empty.",
  "Published websites": "When you publish a website from this browser, its link will appear here.",
};

const status = (p: Project) =>
  p.trashed ? "In Trash" : publishedPath(p) ? "Published version" : p.awaitingBuild ? "Build pending" : "Draft";
const types = (p: Project) => projectPlatforms(p).map(t => t.name).join(", ");

export const defaultListing = { folder: "", sort: "edited" };

// The sidebar preview, result count and full library must describe the same projects.
export function projectListing(projects: Project[], shelf: Shelf, query: string, options: typeof defaultListing) {
  const list = projects.filter(p => inShelf(p, shelf));
  const folders = [
    ...new Set(list.map(p => p.folder).filter((f): f is string => typeof f === "string" && !!f)),
  ].sort();
  const active = folders.includes(options.folder) ? options.folder : "";
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = list.filter(p => {
    if (active && p.folder !== active) return false;
    if (!words.length) return true;
    const haystack = [p.name, p.folder, p.prompt, status(p), types(p)].join(" ").toLowerCase();
    return words.every(word => haystack.includes(word));
  }).sort((a, b) =>
    options.sort === "name"
      ? a.name.localeCompare(b.name)
      : ((b.editedAt ?? 0) - (a.editedAt ?? 0)) * (options.sort === "oldest" ? -1 : 1),
  );
  return { active, folders, shown, sort: options.sort };
}

export function Library({
  update,
  shelf,
  listing,
  changeListing,
  filterBy,
}: {
  filterBy: ProjectFilter;
  listing: ReturnType<typeof projectListing>;
  changeListing: (next: typeof defaultListing) => void;
  update: (next: Project[]) => void;
  shelf: Shelf;
}) {
  const { query } = filterBy;
  const { active, folders, shown, sort } = listing;
  const [compact, layout] = useState(false);
  const [feedback, note] = useState("");
  useLayoutEffect(() => note(""), [query]);
  const [edit, setEdit] = useState<Change>();
  const [problem, setProblem] = useState("");
  const store = useProjectStorage();
  const layoutKey = store.projectStorageKey + ".library-list";
  useLayoutEffect(() => {
    try {
      layout(localStorage.getItem(layoutKey) === "list");
    } catch {}
  }, [layoutKey]);

  function change(p: Project, patch: Pick<Project, "favorite" | "trashed" | "folder">) {
    try {
      update(store.organize(p.id, patch));
      note(
        patch.trashed
          ? "Moved to Trash. You can restore this project."
          : patch.trashed === false
            ? "Project restored."
            : "",
      );
      if ("trashed" in patch || shelf === "Favorites")
        focusProjectSearch();
    } catch {
      note("Could not save. Check available browser storage and try again.");
    }
  }
  function open(project: Project, action: Change["action"]) {
    setProblem("");
    setEdit({ project, action });
  }
  function save(value: string) {
    if (!edit) return;
    const { project, action } = edit;
    try {
      const next =
        action === "folder"
          ? store.organize(project.id, { folder: value.trim() || undefined })
          : store.manageProject(project, action, value);
      update(next);
      note(
        action === "copy"
          ? "Independent copy saved in My projects."
          : action === "delete"
            ? "Project deleted from this browser."
            : "Project updated.",
      );
      setEdit(undefined);
      requestAnimationFrame(() => {
        if (document.activeElement === document.body)
          focusProjectSearch();
      });
    } catch (error) {
      setProblem(
        error instanceof DOMException
          ? "Browser storage unavailable. Free up space and retry."
          : "Project unavailable or changed. Reopen it and retry.",
      );
    }
  }
  return (
    <>
      <div className="ub-library-filter">
        <ProjectSearch {...filterBy} />
        <AppSelect
          label="Project folder"
          value={active}
          options={[{ value: "", label: "All folders" }, ...folders.map((value) => ({ value, label: value }))]}
          onChange={(v) => {
            changeListing({ folder: v, sort });
            note("");
          }}
        />
        <AppSelect
          label="Sort projects"
          value={sort}
          options={[
            { value: "edited", label: "Recently edited" },
            { value: "oldest", label: "Oldest first" },
            { value: "name", label: "Name A–Z" },
          ]}
          onChange={value => changeListing({ folder: active, sort: value })}
        />
        <div className="ub-views">
          {[LayoutGrid, List].map((Icon, i) => (
            <button
              key={i}
              type="button"
              aria-label={i ? "List view" : "Grid view"}
              aria-pressed={compact === !!i}
              onClick={() => {
                layout(!!i);
                try {
                  localStorage.setItem(layoutKey, i ? "list" : "grid");
                } catch {}
              }}
            >
              <Icon size={16} />
            </button>
          ))}
        </div>
      </div>
      <div role="status" className="ub-library-note">
        {feedback ||
          (!shown.length
            ? query.trim()
              ? "No matching projects."
              : empty[shelf]
            : query.trim() ? shown.length + (shown.length === 1 ? " result" : " results")
            : shelf === "Published websites"
              ? "Published links saved in this browser. Open a project to publish an update."
              : "")}
      </div>
      <div className="project-grid ub-library" data-list={compact || undefined}>
        {shown.map((project) => {
          const url = publishedPath(project);
          const body = (
            <>
              {!compact && <ProjectThumbnail project={project} />}
              <span className="project-meta">
                <strong title={project.name}>{project.name}</strong>
                <span className="kind">
                  {[status(project), types(project)].filter(Boolean).join(" · ")}
                </span>
              </span>
            </>
          );
          const actionButton = (action: Change["action"], Icon: typeof Copy) => (
            <button
              type="button"
              title={labels[action]}
              aria-label={labels[action] + " " + project.name}
              onClick={() => open(project, action)}
            >
              <Icon size={16} />
              {action === "folder" && <span>{project.folder || "Folder"}</span>}
              {action === "delete" && labels[action]}
            </button>
          );
          return (
            <article key={project.id} className="project-card">
              {project.trashed ? (
                <div>{body}</div>
              ) : (
                <Link href={"/projects/" + encodeURIComponent(project.id)} aria-label={"Open " + project.name}>
                  {body}
                </Link>
              )}
              {url && !project.trashed && (
                <div className="ub-public-link">
                  <a href={url}>
                    <Globe size={14} />
                    View website
                  </a>
                  <button
                    type="button"
                    onClick={async (e) => {
                      const field = e.currentTarget.parentElement!.querySelector("input")!;
                      try {
                        await navigator.clipboard.writeText(field.value);
                        note("Website link copied.");
                      } catch {
                        field.select();
                        note("Select and copy the website address.");
                      }
                    }}
                  >
                    Copy link
                  </button>
                  <input
                    aria-label={"Published URL for " + project.name}
                    readOnly
                    value={window.location.origin + url}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                </div>
              )}
              <div className="ub-card-tools">
                {project.trashed ? (
                  <>
                    <button type="button" onClick={() => change(project, { trashed: false })}>
                      <RotateCcw size={15} />
                      Restore
                    </button>
                    {actionButton("delete", Trash2)}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      title="Favorite"
                      aria-pressed={!!project.favorite}
                      aria-label={"Favorite " + project.name}
                      onClick={() => change(project, { favorite: !project.favorite })}
                    >
                      <Star size={16} fill={project.favorite ? "currentColor" : "none"} />
                    </button>
                    {actionButton("folder", Folder)}
                    {actionButton("rename", Pencil)}
                    {actionButton("copy", Copy)}
                    <button
                      type="button"
                      title="Move to Trash"
                      aria-label={"Move " + project.name + " to Trash"}
                      onClick={() => change(project, { trashed: true })}
                    >
                      <Trash2 size={16} />
                    </button>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {edit && (
        <BenchDialog title={labels[edit.action]} small close={() => setEdit(undefined)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save(String(new FormData(e.currentTarget).get("value") ?? ""));
            }}
          >
            {edit.action === "delete" ? (
              <p>
                Delete “{edit.project.name}” from this browser? This cannot be undone. Published links, shared
                copies and separate backups will remain.
              </p>
            ) : (
              <label>
                {edit.action === "folder" ? "Folder name" : "Project name"}
                <input
                  data-initial
                  name="value"
                  required={edit.action !== "folder"}
                  maxLength={edit.action === "folder" ? 60 : 120}
                  defaultValue={
                    edit.action === "folder"
                      ? edit.project.folder
                      : edit.action === "copy"
                        ? edit.project.name.slice(0, 113) + " (copy)"
                        : edit.project.name
                  }
                />
              </label>
            )}
            {edit.action === "folder" && (
              <>
                <p>Enter a new folder or leave blank to remove the project from its folder.</p>
                <div className="bench-actions">
                  {folders.map((name) => (
                    <button key={name} type="button" onClick={() => save(name)}>
                      {name}
                    </button>
                  ))}
                </div>
              </>
            )}
            <p role="status">{problem}</p>
            <div className="bench-actions">
              <button type="button" onClick={() => setEdit(undefined)}>
                Cancel
              </button>
              <button className={edit.action === "delete" ? "danger-tool" : "primary-tool"}>
                {edit.action === "delete" ? "Confirm deletion" : "Save"}
              </button>
            </div>
          </form>
        </BenchDialog>
      )}
    </>
  );
}
