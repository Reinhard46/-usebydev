import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAccountSession } from "../auth/client";
import Link from "next/link";
import { ExternalLink, X } from "lucide-react";
import { useProjectStorage } from "../build/project-scope";
import { projectPlatforms } from "../build/project-data";
import type { Project } from "../build/project-data";
import { RepositoryForm, useRepositoryEditor } from "../github/repository-editor";
import { GitHubMark } from "../github/mark";
import { githubRepository } from "../github/repository-url";
import AppSelect from "../ui/app-select";
import SourceControlRepositoryPicker from "./source-control-repository-picker";
import "./account-security-settings.css";
import "./source-control-settings.css";

type DialogState = { project: Project; description: string; browse?: boolean; result?: string };

function RepositoryDialog({ project, description, browse: browseOnOpen, result, onClose, onSaved }: DialogState & {
  onClose: () => void;
  onSaved: (project: Project) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [browse, setBrowse] = useState(Boolean(browseOnOpen));
  const [picked, setPicked] = useState<{ url: string; account: string }>();
  const editor = useRepositoryEditor(project, saved => {
    onSaved(saved);
    dialog.current?.close();
  });

  useLayoutEffect(() => {
    const panel = dialog.current;
    panel?.showModal();
    editor.focusField();
    return () => panel?.close();
  }, []);

  return <dialog ref={dialog} className="account-dialog repository-dialog" aria-labelledby={id + "-title"}
    onCancel={event => {
      event.stopPropagation();
      if (editor.confirm) { event.preventDefault(); editor.setConfirm(false); editor.focusField(); }
    }} onClose={event => {
      event.stopPropagation();
      if (!event.currentTarget.open) onClose();
    }}>
    <header className="account-dialog-heading">
      <h2 id={id + "-title"}>{editor.hasLink ? "Manage repository link" : "Link a repository"}</h2>
      <button type="button" className="icon-button" aria-label="Close dialog" onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /></button>
    </header>
    <p className="repository-dialog-project">{editor.name}<span>{description}</span></p>
    <button type="button" className="secondary" aria-expanded={browse} aria-controls={id + "-picker"}
      disabled={editor.busy || editor.confirm || editor.blocked} onClick={() => setBrowse(!browse)}>
      <GitHubMark size={16} aria-hidden="true" /> Browse GitHub repositories
    </button>
    <div id={id + "-picker"} hidden={!browse}>
      {browse && <SourceControlRepositoryPicker projectId={project.id} value={githubRepository(editor.url) ?? ""}
        selectedAccount={picked?.url === editor.url ? picked.account : undefined}
        onChange={(url, account) => { setPicked({ url, account }); editor.change(url); }}
        onAccountChange={() => { if (picked?.url === editor.url) editor.change(""); setPicked(undefined); }}
        result={result} disabled={editor.busy || editor.confirm || editor.blocked} />}
    </div>
    <RepositoryForm editor={{ ...editor, change(value) { setPicked(undefined); editor.change(value); } }} cancel={() => dialog.current?.close()} />
  </dialog>;
}

export default function SourceControlSettings({ projects, currentProjectId, unreadable, retry }: {
  projects: Project[] | undefined;
  currentProjectId?: string;
  unreadable: boolean;
  retry: () => void;
}) {
  const { projectStorageKey } = useProjectStorage();
  const session = useAccountSession();
  const [projectId, setProjectId] = useState<string>();
  const [dialog, setDialog] = useState<DialogState>();
  const [feedback, setFeedback] = useState("");
  const [confirmedProjects, setConfirmedProjects] = useState<Project[]>();
  const action = useRef<HTMLButtonElement>(null);
  const pickerId = useId();
  useLayoutEffect(() => {
    if (!unreadable) setConfirmedProjects(projects);
  }, [projects, unreadable]);
  const visibleProjects = unreadable ? confirmedProjects : projects;
  const projectOptions = useMemo(() => {
    const prefixCounts = new Map<string, number>();
    for (const { id } of projects ?? []) {
      const prefix = id.slice(0, 8);
      prefixCounts.set(prefix, (prefixCounts.get(prefix) ?? 0) + 1);
    }
    return (visibleProjects ?? []).map((project) => {
      const prefix = project.id.slice(0, 8);
      const displayId = prefixCounts.get(prefix) === 1 ? prefix : project.id;
      const platforms = projectPlatforms(project).map(({ name }) => name).join(", ");
      return { value: project.id, label: project.name, description: `${platforms} · ${displayId}`, project };
    });
  }, [visibleProjects]);
  const selected = projectId ? projectOptions.find(({ value }) => value === projectId)
    : projectOptions.find(({ value }) => value === currentProjectId) ?? projectOptions[0];
  const repository = githubRepository(selected?.project.repository);
  const repositoryName = repository?.slice("https://github.com/".length);
  const unavailable = !!projectId && !selected;
  const damaged = selected?.project.repository !== undefined && !repository;
  const label = repository || damaged ? "Manage link" : "Link repository";

  useLayoutEffect(() => {
    setFeedback("");
  }, [selected?.value, selected?.project.repository, unreadable]);

  useEffect(() => {
    if (!projects || unreadable || currentProjectId) return;
    const url = new URL(window.location.href);
    const id = url.searchParams.get("githubProject");
    if (!id) return;
    const result = url.searchParams.get("result") ?? undefined;
    url.searchParams.delete("githubProject");
    url.searchParams.delete("result");
    window.history.replaceState(window.history.state, "", url);
    const option = projectOptions.find(item => item.value === id);
    if (option) {
      setProjectId(id);
      setDialog({ project: option.project, description: option.description, browse: true, result });
    } else setFeedback("The project for this GitHub connection is no longer available in this browser.");
  }, [currentProjectId, projects, projectOptions, unreadable]);

  const saved = useRef<Project | undefined>(undefined);
  return <section className="appearance-card" aria-labelledby="project-repositories-heading">
    <h2 id="project-repositories-heading">Project repositories</h2>
    <p>Save one GitHub URL per project in this browser. Linking does not upload or sync files.</p>
    <p>To send files, open the project and choose GitHub, then Push latest files. Review the branch and changes before confirming.
      {" "}<a className="repository-text-link" href="/help#source-control">GitHub guide</a></p>
    {unreadable && <div className="repository-storage-warning" role="alert">
      {projectStorageKey ? "Couldn’t read saved projects." : "Couldn’t verify your account."}
      <button type="button" className="secondary" onClick={() => projectStorageKey ? retry() : void session.refetch()}>Retry</button>
    </div>}
    {unavailable && !unreadable && <p role="alert">The selected project is no longer available. Choose another project.</p>}
    {!visibleProjects ? !unreadable && <p role="status">Loading projects…</p> : projectOptions.length ? <>
      <div className="source-control-picker">
        <label htmlFor={pickerId}>Project</label>
        <AppSelect id={pickerId} label="Project" value={selected?.value ?? ""} options={projectOptions} withinWorkspace
          searchPlaceholder="Search projects" disabled={unreadable} describedBy={selected ? pickerId + "-description" : undefined}
          onChange={value => { setProjectId(value); setFeedback(""); }} />
      </div>
      {selected && <div className="source-control-repository">
        <div className="source-control-project">
          <h3>{selected.value === currentProjectId ? selected.label
            : <Link href={`/projects/${encodeURIComponent(selected.value)}`}>{selected.label}</Link>}</h3>
          <p id={pickerId + "-description"}>{selected.description}</p>
          <p className="source-control-repository-status">
            {repository && <a className="repository-text-link" href={repository} rel="noreferrer" aria-label={repositoryName + " on GitHub"}>
              {repositoryName} <ExternalLink size={14} aria-hidden="true" />
            </a>}
            <span>{unreadable ? "Last known status" : damaged ? "Invalid saved link" : repository ? "Repository link saved" : "No repository linked"}</span>
          </p>
        </div>
        <button ref={action} type="button" className="secondary" aria-haspopup="dialog" disabled={unreadable}
          aria-label={label + " for " + selected.label} onClick={() => {
            setFeedback("");
            setProjectId(selected.value);
            setDialog({ project: selected.project, description: selected.description });
          }}>{label}</button>
      </div>}
    </> : !unreadable && <>
      <p>No projects yet.</p>
      <div className="workspace-detail-actions"><Link className="secondary" href="/build">Open Build</Link></div>
    </>}
    <p className="source-control-feedback" role="status">{feedback}</p>
    {dialog && <RepositoryDialog key={dialog.project.id} {...dialog}
      onSaved={updated => { saved.current = updated; }}
      onClose={() => {
        const result = saved.current;
        saved.current = undefined;
        setDialog(undefined);
        if (result && selected?.value === result.id && result.repository === selected.project.repository) {
          setFeedback(result.repository ? "Repository link saved." : "Repository link removed.");
        }
        (action.current ?? document.getElementById(pickerId))?.focus({ preventScroll: true });
      }} />}
  </section>;

}
