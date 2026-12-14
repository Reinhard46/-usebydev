import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { ExternalLink, X } from "lucide-react";
import { loadProjects, saveProject } from "../build/project-data";
import type { Project } from "../build/project-data";
import { addWorkspaceNotice } from "../build/workspace-notices";
import { GitHubMark } from "../github/mark";
import { githubRepository } from "../github/repository-url";
import SourceControlRepositoryPicker from "./source-control-repository-picker";
import "./account-security-settings.css";
import "./source-control-settings.css";

function RepositoryDialog({ project, browseOnOpen, result, onClose, onSave }: {
  project: Project;
  browseOnOpen?: boolean;
  result?: string;
  onClose: () => void;
  onSave: (repository: string | undefined) => boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const existing = githubRepository(project.repository);
  const [url, setUrl] = useState(existing ?? "");
  const [browse, setBrowse] = useState(Boolean(browseOnOpen));
  const [error, setError] = useState("");

  useLayoutEffect(() => {
    const panel = dialog.current;
    panel?.showModal();
    field.current?.focus({ preventScroll: true });
    return () => panel?.close();
  }, []);

  function changeUrl(value: string) {
    setUrl(value);
    setError("");
  }

  function update(repository?: string) {
    if (onSave(repository)) dialog.current?.close();
    else setError("This project is no longer available in this workspace.");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const repository = githubRepository(url);
    if (repository) update(repository);
    else {
      setError("Enter a GitHub repository URL such as https://github.com/owner/repository.");
      field.current?.focus();
    }
  }

  return <dialog ref={dialog} className="account-dialog repository-dialog" aria-labelledby={`${id}-title`}
    onCancel={(event) => event.stopPropagation()} onClose={(event) => {
      event.stopPropagation();
      if (!event.currentTarget.open) onClose();
    }}>
    <header className="account-dialog-heading">
      <h2 id={`${id}-title`}>{existing ? "Manage repository link" : "Link a repository"}</h2>
      <button type="button" className="icon-button" aria-label="Close dialog" onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /></button>
    </header>
    <p className="repository-dialog-project">{project.name}</p>
    <button type="button" className="secondary" aria-expanded={browse} aria-controls={`${id}-picker`} onClick={() => setBrowse(!browse)}>
      <GitHubMark size={16} aria-hidden="true" /> Browse GitHub repositories
    </button>
    <div id={`${id}-picker`} hidden={!browse}>
      {browse && <SourceControlRepositoryPicker projectId={project.id} value={githubRepository(url) ?? ""} onChange={changeUrl} result={result} />}
    </div>
    <form className="repository-dialog-form" noValidate onSubmit={submit}>
      <label htmlFor={`${id}-url`}>Repository URL</label>
      <input ref={field} id={`${id}-url`} type="url" required autoComplete="off" spellCheck={false} value={url}
        placeholder="https://github.com/owner/repository" aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => changeUrl(event.target.value)} />
      {error && <p id={`${id}-error`} role="alert" className="repository-error">{error}</p>}
      <div className="account-dialog-actions repository-dialog-actions">
        {existing && <button type="button" className="secondary repository-remove" onClick={() => update()}>Remove link</button>}
        <button type="button" className="secondary" onClick={() => dialog.current?.close()}>Cancel</button>
        <button type="submit" className="secondary repository-save" disabled={!url.trim() || url === existing}>Save link</button>
      </div>
    </form>
  </dialog>;
}

export default function SourceControlSettings({ projects, currentProjectId, onProjectsChange }: {
  projects: Project[] | undefined;
  currentProjectId?: string;
  onProjectsChange: (projects: Project[]) => void;
}) {
  const [selection, setSelection] = useState<{ project: Project; browse?: boolean; result?: string }>();
  const [feedback, setFeedback] = useState("");
  const [temporaryLinks, setTemporaryLinks] = useState<Set<string>>(new Set());
  const buttons = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    if (!projects || currentProjectId) return;
    const url = new URL(window.location.href);
    const id = url.searchParams.get("githubProject");
    if (!id) return;
    const result = url.searchParams.get("result") ?? undefined;
    url.searchParams.delete("githubProject");
    url.searchParams.delete("result");
    window.history.replaceState(window.history.state, "", url);
    const project = projects.find((item) => item.id === id);
    if (project) {
      buttons.current.get(id)?.focus({ preventScroll: true });
      setSelection({ project, browse: true, result });
    } else setFeedback("The project for this GitHub connection is no longer available in this browser.");
  }, [currentProjectId, projects]);

  function saveLink(projectId: string, repository?: string) {
    const project = loadProjects().projects.find(({ id }) => id === projectId);
    if (!project) return false;
    const saved = saveProject({ ...project, repository });
    onProjectsChange(saved.projects);
    setTemporaryLinks((previous) => saved.persisted ? new Set() : new Set([...previous, projectId]));
    const title = repository ? "Repository link saved" : "Repository link removed";
    if (saved.persisted) addWorkspaceNotice({ topic: "connectors", title, detail: project.name, projectId });
    setFeedback(saved.persisted ? `${title}.` : `${title} for this visit only.`);
    return true;
  }

  return <section className="appearance-card" aria-labelledby="project-repositories-heading">
    <h2 id="project-repositories-heading">Project repositories</h2>
    <p>Each project can link to one GitHub repository.</p>
    {!projects ? <p role="status">Loading projects…</p> : projects.length ? <ul className="workspace-detail-list source-control-list">
      {projects.map((project) => {
        const repository = githubRepository(project.repository);
        const name = repository?.slice("https://github.com/".length);
        return <li key={project.id}>
          <div className="source-control-project">
            <h3>{project.id === currentProjectId ? project.name : <Link href={`/projects/${encodeURIComponent(project.id)}`}>{project.name}</Link>}</h3>
            {repository && <a className="repository-text-link" href={repository} rel="noreferrer" aria-label={`${name} on GitHub`}>
              {name} <ExternalLink size={14} aria-hidden="true" />
            </a>}
            <p>{repository ? temporaryLinks.has(project.id) ? "Linked for this visit" : "Repository link saved" : "No repository linked"}</p>
          </div>
          <button ref={(node) => {
            if (node) buttons.current.set(project.id, node);
            else buttons.current.delete(project.id);
          }} type="button" className="secondary" aria-haspopup="dialog" aria-label={`${repository ? "Manage link" : "Link repository"} for ${project.name}`}
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              setFeedback("");
              setSelection({ project });
            }}>{repository ? "Manage link" : "Link repository"}</button>
        </li>;
      })}
    </ul> : <>
      <p>No projects yet.</p>
      <div className="workspace-detail-actions"><Link className="secondary" href="/build">Open Build</Link></div>
    </>}
    <p className="source-control-feedback" role="status">{feedback}</p>
    {selection && <RepositoryDialog project={selection.project} browseOnOpen={selection.browse} result={selection.result}
      onClose={() => setSelection(undefined)} onSave={(repository) => saveLink(selection.project.id, repository)} />}
  </section>;
}
