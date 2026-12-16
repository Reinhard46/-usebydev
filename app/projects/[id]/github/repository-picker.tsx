"use client";

import { useEffect, useRef, useState } from "react";
import { useProjectStorage } from "../../../build/project-scope";
import type { GitHubRepository } from "../../../github/repositories";
import { useNotificationIdentity, addWorkspaceNotice } from "../../../build/workspace-notices";
import AppSelect from "../../../ui/app-select";

export default function RepositoryPicker({ projectId, repositories }: { projectId: string; repositories: GitHubRepository[] }) {
  const { loadProjects, saveRepositoryLink } = useProjectStorage();
  const { scope: noticeScope } = useNotificationIdentity();
  const [selected, setSelected] = useState("");
  const [projectName, setProjectName] = useState<string | null>();
  const [feedback, setFeedback] = useState("");
  const [linked, setLinked] = useState(false);

  const expected = useRef<string | undefined>(undefined);
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);

  function reload() {
    const stored = loadProjects();
    if (!stored.persisted) { setFeedback("Couldn’t read your project. Reload to retry."); return; }
    const project = stored.projects.find(({ id }) => id === projectId);
    setProjectName(project?.name ?? null);
    expected.current = project?.repository;
    setFeedback("");
    setConflict(false);
  }

  useEffect(() => {
    reload();
    return () => request.current?.abort();
  }, [projectId]);

  async function linkRepository() {
    const repo = repositories.find(({ url }) => url === selected);
    if (!repo || request.current || conflict) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const result = await saveRepositoryLink(projectId, expected.current, repo.url, controller.signal);
      if (controller.signal.aborted) return;
      if (typeof result === "string") {
        if (result === "conflict") {
          setConflict(true);
          setFeedback("The link changed. Reload it before choosing again.");
        } else if (result === "unchanged") setFeedback("This repository is already linked.");
        else setFeedback("Couldn’t update the link. Check the project and retry.");
        return;
      }
      expected.current = result.repository;
      addWorkspaceNotice(noticeScope, { topic: "connectors", title: "GitHub repository linked", detail: result.name, projectId });
      setLinked(true);
      setFeedback(`Linked ${repo.name}. Your project tab is ready.`);
    } catch {
      if (!controller.signal.aborted) setFeedback("Couldn’t save the link. Check browser storage and try again.");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  if (projectName === null) return <p>Open this project in the same browser before linking a repository.</p>;
  if (!repositories.length) return <p>GitHub did not return any repositories for this installation.</p>;
  return <div className="github-picker-actions">
    {projectName && <p>Project <strong>{projectName}</strong></p>}
    <div className="settings-detail-field">
      <label htmlFor="github-repository">Repository</label>
      <div className="settings-detail-select">
        <AppSelect id="github-repository" label="Repository" disabled={busy || conflict} value={selected} onChange={(value) => {
          setSelected(value);
          setLinked(false);
          setFeedback("");
        }} options={[
          { value: "", label: "Choose a repository" },
          ...repositories.map(({ url, name, private: isPrivate }) => ({ value: url, label: isPrivate ? `${name} · Private` : name })),
        ]} />
      </div>
    </div>
    <button className="secondary github-picker-primary" type="button" onClick={linkRepository} disabled={!selected || !projectName || linked || busy || conflict}>Link repository</button>
    {conflict && <button type="button" className="secondary" onClick={() => { setSelected(""); reload(); }}>Reload link</button>}
    <p className="settings-detail-feedback" role="status">{feedback}</p>
  </div>;
}
