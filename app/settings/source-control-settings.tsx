import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { ExternalLink, X } from "lucide-react";
import { useProjectStorage } from "../build/project-scope";
import { projectPlatforms } from "../build/project-data";
import type { Project } from "../build/project-data";
import { useNotificationIdentity, addWorkspaceNotice } from "../build/workspace-notices";
import { GitHubMark } from "../github/mark";
import { githubRepository } from "../github/repository-url";
import AppSelect from "../ui/app-select";
import SourceControlRepositoryPicker from "./source-control-repository-picker";
import "./account-security-settings.css";
import "./source-control-settings.css";

function RepositoryDialog({ project, description, browseOnOpen, result, onClose, onSave }: {
  project: Project;
  description: string;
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
    <p className="repository-dialog-project">
      {project.name}
      <span>{description}</span>
    </p>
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
  const { loadProjects, saveProject } = useProjectStorage();
  const { scope: noticeScope } = useNotificationIdentity();
  const [projectId, setProjectId] = useState<string>();
  const [dialog, setDialog] = useState<{ projectId: string; browse?: boolean; result?: string }>();
  const [feedback, setFeedback] = useState("");
  const [temporaryLinks, setTemporaryLinks] = useState<Set<string>>(new Set());
  const action = useRef<HTMLButtonElement>(null);
  const pickerId = useId();
  const projectOptions = useMemo(() => {
    const prefixCounts = new Map<string, number>();
    for (const { id } of projects ?? []) {
      const prefix = id.slice(0, 8);
      prefixCounts.set(prefix, (prefixCounts.get(prefix) ?? 0) + 1);
    }
    return (projects ?? []).map((project) => {
      const prefix = project.id.slice(0, 8);
      const displayId = prefixCounts.get(prefix) === 1 ? prefix : project.id;
      const platforms = projectPlatforms(project).map(({ name }) => name).join(", ");
      return { value: project.id, label: project.name, description: `${platforms} · ${displayId}`, project };
    });
  }, [projects]);
  const selected = projectOptions.find(({ value }) => value === projectId)
    ?? projectOptions.find(({ value }) => value === currentProjectId)
    ?? projectOptions[0];
  const dialogProject = dialog && projectOptions.find(({ value }) => value === dialog.projectId);

  useEffect(() => {
    if (!projects || currentProjectId) return;
    const url = new URL(window.location.href);
    const id = url.searchParams.get("githubProject");
    if (!id) return;
    const result = url.searchParams.get("result") ?? undefined;
    url.searchParams.delete("githubProject");
    url.searchParams.delete("result");
    window.history.replaceState(window.history.state, "", url);
    if (projects.some((project) => project.id === id)) {
      setProjectId(id);
      setDialog({ projectId: id, browse: true, result });
    } else setFeedback("The project for this GitHub connection is no longer available in this browser.");
  }, [currentProjectId, projects]);

  function saveLink(projectId: string, repository?: string) {
    const project = loadProjects().projects.find(({ id }) => id === projectId);
    if (!project) return false;
    const saved = saveProject({ ...project, repository });
    onProjectsChange(saved.projects);
    setTemporaryLinks((previous) => saved.persisted ? new Set() : new Set([...previous, projectId]));
    const title = repository ? "Repository link saved" : "Repository link removed";
    if (saved.persisted) addWorkspaceNotice(noticeScope, { topic: "connectors", title, detail: project.name, projectId });
    setFeedback(saved.persisted ? `${title}.` : `${title} for this visit only.`);
    return true;
  }

  const repository = githubRepository(selected?.project.repository);
  const repositoryName = repository?.slice("https://github.com/".length);

  return <section className="appearance-card" aria-labelledby="project-repositories-heading">
    <h2 id="project-repositories-heading">Project repositories</h2>
    <p>Each project can link to one GitHub repository.</p>
    {!projects ? <p role="status">Loading projects…</p> : selected ? <>
      <div className="source-control-picker">
        <label htmlFor={pickerId}>Project</label>
        <AppSelect id={pickerId} label="Project" value={selected.value} options={projectOptions} withinWorkspace
          searchPlaceholder="Search projects" describedBy={`${pickerId}-description`} onChange={(value) => {
            setProjectId(value);
            setFeedback("");
          }} />
      </div>
      <div className="source-control-repository">
        <div className="source-control-project">
          <h3>{selected.value === currentProjectId ? selected.label
            : <Link href={`/projects/${encodeURIComponent(selected.value)}`}>{selected.label}</Link>}</h3>
          <p id={`${pickerId}-description`}>{selected.description}</p>
          <p className="source-control-repository-status">
            {repository && <a className="repository-text-link" href={repository} rel="noreferrer" aria-label={`${repositoryName} on GitHub`}>
              {repositoryName} <ExternalLink size={14} aria-hidden="true" />
            </a>}
            <span>{repository ? temporaryLinks.has(selected.value) ? "Linked for this visit" : "Repository link saved" : "No repository linked"}</span>
          </p>
        </div>
        <button ref={action} type="button" className="secondary" aria-haspopup="dialog"
          aria-label={`${repository ? "Manage link" : "Link repository"} for ${selected.label}`} onClick={() => {
            setFeedback("");
            setDialog({ projectId: selected.value });
          }}>{repository ? "Manage link" : "Link repository"}</button>
      </div>
    </> : <>
      <p>No projects yet.</p>
      <div className="workspace-detail-actions"><Link className="secondary" href="/build">Open Build</Link></div>
    </>}
    <p className="source-control-feedback" role="status">{feedback}</p>
    {dialog && dialogProject && <RepositoryDialog key={dialog.projectId} project={dialogProject.project} description={dialogProject.description}
      browseOnOpen={dialog.browse} result={dialog.result} onClose={() => {
        setDialog(undefined);
        action.current?.focus({ preventScroll: true });
      }} onSave={(value) => saveLink(dialog.projectId, value)} />}
  </section>;
}
