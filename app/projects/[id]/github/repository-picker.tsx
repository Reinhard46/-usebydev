"use client";

import { useEffect, useState } from "react";
import { useProjectStorage } from "../../../build/project-scope";
import type { GitHubRepository } from "../../../github/repositories";
import { useNotificationIdentity, addWorkspaceNotice } from "../../../build/workspace-notices";
import AppSelect from "../../../ui/app-select";

export default function RepositoryPicker({ projectId, repositories }: { projectId: string; repositories: GitHubRepository[] }) {
  const { loadProjects, saveProject } = useProjectStorage();
  const { scope: noticeScope } = useNotificationIdentity();
  const [selected, setSelected] = useState("");
  const [projectName, setProjectName] = useState<string | null>();
  const [feedback, setFeedback] = useState("");
  const [linked, setLinked] = useState(false);

  useEffect(() => {
    const project = loadProjects().projects.find(({ id }) => id === projectId);
    setProjectName(project?.name ?? null);
  }, [projectId]);

  function linkRepository() {
    const repo = repositories.find(({ url }) => url === selected);
    if (!repo) return;
    const project = loadProjects().projects.find(({ id }) => id === projectId);
    if (!project) {
      setFeedback("Open this project in the same browser before linking a repository.");
      return;
    }
    const { persisted } = saveProject({ ...project, repository: repo.url });
    if (persisted) {
      addWorkspaceNotice(noticeScope, { topic: "connectors", title: "GitHub repository linked", detail: project.name, projectId });
      setLinked(true);
      setFeedback(`Linked ${repo.name}. Your project tab is ready.`);
    } else {
      setFeedback("Your browser couldn't save the link. Return to the project and try again.");
    }
  }

  if (projectName === null) return <p>Open this project in the same browser before linking a repository.</p>;
  if (!repositories.length) return <p>GitHub did not return any repositories for this installation.</p>;
  return <div className="github-picker-actions">
    {projectName && <p>Project <strong>{projectName}</strong></p>}
    <div className="settings-detail-field">
      <label htmlFor="github-repository">Repository</label>
      <div className="settings-detail-select">
        <AppSelect id="github-repository" label="Repository" value={selected} onChange={(value) => {
          setSelected(value);
          setLinked(false);
          setFeedback("");
        }} options={[
          { value: "", label: "Choose a repository" },
          ...repositories.map(({ url, name, private: isPrivate }) => ({ value: url, label: isPrivate ? `${name} · Private` : name })),
        ]} />
      </div>
    </div>
    <button className="secondary github-picker-primary" type="button" onClick={linkRepository} disabled={!selected || !projectName || linked}>Link repository</button>
    <p className="settings-detail-feedback" role="status">{feedback}</p>
  </div>;
}
