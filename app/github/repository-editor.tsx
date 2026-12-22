"use client";

import { useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useProjectStorage } from "../build/project-scope";
import type { Project } from "../build/project-data";
import { addWorkspaceNotice, useNotificationIdentity } from "../build/workspace-notices";
import { githubRepository, sameRepository } from "./repository-url";
import "./repository-editor.css";

type Problem = "unreadable" | "missing" | "conflict" | "failed" | "invalid";
type LinkProject = Pick<Project, "id" | "name" | "repository">;

export function useRepositoryEditor(project: LinkProject, onSaved?: (saved: Project) => void, followPicker = false) {
  const { loadProjects, projectStorageKey, saveRepositoryLink } = useProjectStorage();
  const { scope } = useNotificationIdentity();
  const [base, setBase] = useState<LinkProject>(project);
  const [url, setUrl] = useState(githubRepository(project.repository) ?? "");
  const [problem, setProblem] = useState<Problem>();
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const previous = useRef(project.repository);
  const pendingRemoval = useRef(false);
  const existing = githubRepository(base.repository);
  const hasLink = base.repository !== undefined;
  const blocked = problem === "missing" || problem === "unreadable" || problem === "conflict";
  const dirty = !!url.trim() && !sameRepository(url, existing);

  function accept(saved: LinkProject, keepDraft = false) {
    pendingRemoval.current = false;
    previous.current = saved.repository;
    setBase(saved);
    if (!keepDraft) setUrl(githubRepository(saved.repository) ?? "");
    setConfirm(false);
    setMessage("");
    setProblem(undefined);
  }

  function refresh(mode: "check" | "reload" | "keep" = "check") {
    const stored = loadProjects();
    const current = stored.projects.find(item => item.id === project.id);
    if (!stored.persisted || !current) {
      setProblem(stored.persisted ? "missing" : "unreadable");
      setConfirm(false);
      return;
    }
    if (mode !== "check") accept(current, mode === "keep");
    else if (current.repository !== previous.current) {
      setProblem("conflict");
      setMessage("");
      setConfirm(false);
    } else {
      setBase(current);
      setProblem(value => value === "missing" || value === "unreadable" || value === "conflict" ? undefined : value);
    }
  }

  // The project picker links in a second tab. Follow it only while this form is untouched.
  const syncSelection = useEffectEvent(() => {
    if (followPicker && !request.current && !confirm && !problem && url === (existing ?? "")) {
      const saved = loadProjects().projects.find(item => item.id === project.id);
      if (saved && saved.repository !== previous.current) return refresh("reload");
    }
    refresh();
  });

  useLayoutEffect(() => {
    refresh("reload");
    function sync(event: StorageEvent) {
      if (event.key === projectStorageKey || event.key === null) syncSelection();
    }
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("storage", sync);
      request.current?.abort();
    };
  }, [project.id, projectStorageKey]);

  function change(value: string) {
    if (request.current) return;
    pendingRemoval.current = false;
    setUrl(value);
    setMessage("");
    setConfirm(false);
    if (!blocked) setProblem(undefined);
  }

  async function save(remove = false) {
    if (request.current || problem === "missing" || problem === "conflict") return;
    if (!remove && !githubRepository(url)) {
      setProblem("invalid");
      field.current?.focus({ preventScroll: true });
      return;
    }
    if (!remove && !dirty) return;
    const controller = new AbortController();
    request.current = controller;
    pendingRemoval.current = remove;
    setBusy(true);
    setMessage("");
    setConfirm(false);
    let result: Awaited<ReturnType<typeof saveRepositoryLink>>;
    try {
      result = await saveRepositoryLink(project.id, previous.current, remove ? undefined : url, controller.signal);
    } catch {
      if (!controller.signal.aborted) setProblem("failed");
      return;
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
    if (controller.signal.aborted) return;
    if (typeof result === "string") {
      if (result === "unchanged") refresh("reload");
      else setProblem(result);
      return;
    }
    accept(result);
    const title = remove ? "Repository link removed" : "Repository link saved";
    setMessage(title + ".");
    onSaved?.(result);
    addWorkspaceNotice(scope, { topic: "connectors", title, detail: result.name, projectId: result.id });
  }

  function focusField() { field.current?.focus({ preventScroll: true }); }

  function retry() {
    focusField();
    if (problem === "failed" || (problem === "unreadable" && (dirty || pendingRemoval.current))) {
      void save(pendingRemoval.current);
    } else refresh();
  }

  function confirmRemoval() {
    if (busy || blocked) return;
    setProblem(undefined);
    setMessage("");
    setConfirm(true);
  }

  return { confirmRemoval, name: base.name, existing: blocked ? undefined : existing, hasLink, url, change, problem, message, dirty,
    blocked, confirm, setConfirm, busy, field, focusField, save, refresh, retry };
}

export function RepositoryForm({ editor, panel = false, extra, cancel }: {
  editor: ReturnType<typeof useRepositoryEditor>;
  panel?: boolean;
  extra?: ReactNode;
  cancel?: () => void;
}) {
  const uid = useId();
  const id = panel ? "project-repository" : uid + "-url";
  const { existing, hasLink, url, change, problem, message, dirty, blocked, confirm, setConfirm,
    busy, field, focusField, save, refresh, retry } = editor;
  const alerts = {
    conflict: "This link changed elsewhere. Review the latest link or keep your draft.",
    missing: "Project unavailable. Copy your draft before closing.",
    unreadable: "Couldn’t read the project. Your draft is still here.",
    invalid: "Enter a GitHub URL like https://github.com/owner/repository.",
    failed: "Couldn’t save. Your draft is still here.",
  };
  const damaged = hasLink && !existing && !blocked;
  function choose(keep: boolean) {
    refresh(keep ? "keep" : "reload");
    focusField();
  }
  function cancelRemoval() {
    setConfirm(false);
    focusField();
  }
  return <form className={(panel ? "project-panel-link" : "repository-dialog-form") + " repository-edit"}
    noValidate onSubmit={event => {
      event.preventDefault();
      if (!blocked && dirty && !confirm) void save();
    }} onKeyDown={event => {
      if (confirm && event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        cancelRemoval();
      }
    }}>
    <label htmlFor={id}>Repository URL</label>
    <input ref={field} id={id} type="url" autoComplete="off" spellCheck={false} required value={url}
      readOnly={busy || problem === "missing" || confirm} placeholder="https://github.com/owner/repository"
      aria-invalid={problem === "invalid"} aria-describedby={uid + "-result"}
      onChange={event => change(event.target.value)} />
    <div className="repository-result" id={uid + "-result"}>
      {problem ? <span role="alert">{alerts[problem]}</span>
        : confirm ? <span role="status">Remove the link from {editor.name}? The GitHub repository stays intact.</span>
        : <span role="status">{busy ? "Saving…" : damaged ? "Invalid saved link. Replace or remove it." : message}</span>}
      {problem === "conflict" ? <>
        <button className="secondary" type="button" onClick={() => choose(false)}>Use latest</button>
        <button className="secondary" type="button" onClick={() => choose(true)}>Keep draft</button>
      </> : problem && problem !== "invalid" ? <>
        <button className="secondary" type="button" disabled={busy} onClick={retry}>Retry</button>
        {problem === "failed" && <button className="secondary" type="button" onClick={() => choose(false)}>Discard</button>}
      </> : null}
    </div>
    <div className="repository-action-layer">
      <div className={panel ? "project-panel-actions" : "account-dialog-actions repository-dialog-actions"} inert={confirm}>
        {hasLink && <button type="button" className="secondary repository-remove" disabled={blocked || busy}
          onClick={editor.confirmRemoval}>Remove link</button>}
        {cancel && <button type="button" className="secondary" onClick={cancel}>Cancel</button>}
        <button type="submit" className="secondary repository-save" disabled={blocked || busy || confirm || !dirty}
          onClick={focusField}>{panel ? "Save repository" : "Save link"}</button>
        {extra}
      </div>
      {confirm && <div className="repository-confirm">
        <button type="button" className="secondary" autoFocus onClick={cancelRemoval}>Cancel</button>
        <button type="button" className="secondary" onClick={() => { focusField(); void save(true); }}>Confirm removal</button>
      </div>}
    </div>
  </form>;
}
