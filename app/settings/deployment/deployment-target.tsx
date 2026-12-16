"use client";

import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { useAccountSession } from "../../auth/client";
import { useProjectStorage } from "../../build/project-scope";
import AppSelect from "../../ui/app-select";
import type { ProjectStackSelection } from "../stacks/stacks-settings";
import {
  deploymentKeyFor, deploymentTargets, includesWebsite, isDeploymentTarget, legacyDeploymentKey,
  previousDeploymentTarget, readDeploymentTarget, saveDeploymentTarget, targetVersion,
  type DeploymentTarget, type TargetRead,
} from "./preferences";

type Snapshot = {
  target?: DeploymentTarget;
  name?: string;
  version: string;
  problem?: "invalid" | "unreadable" | "missing" | "mobile";
  inherited?: boolean;
  canImport?: boolean;
};

function fromDefault(saved: TargetRead): Snapshot {
  if (saved.state === "invalid" || saved.state === "unreadable") return { problem: saved.state, version: saved.version };
  return { target: saved.value, version: saved.version };
}

function AccountRetry() {
  const session = useAccountSession();
  return <div className="deployment-result">
    <span role="alert">We couldn’t check your account. Your settings are unchanged.</span>
    <button type="button" className="secondary" onClick={() => void session.refetch()}>Retry</button>
  </div>;
}

export default function DeploymentTargetSetting({ project }: { project?: ProjectStackSelection }) {
  const { projectStorageKey } = useProjectStorage();
  return projectStorageKey ? <TargetEditor scope={projectStorageKey} project={project} /> : <AccountRetry />;
}

function TargetEditor({ scope, project }: { scope: string; project?: ProjectStackSelection }) {
  const { loadProjects, saveBuildSettings } = useProjectStorage();
  const id = project?.id;
  const [saved, setSaved] = useState<Snapshot>();
  const [feedback, setFeedback] = useState("");
  const [retry, setRetry] = useState<DeploymentTarget>();
  const field = useRef<HTMLDivElement>(null);

  function read(): Snapshot {
    if (!id) {
      const value = readDeploymentTarget(scope);
      return { ...fromDefault(value), canImport: value.state === "empty" && !!previousDeploymentTarget() };
    }
    const stored = loadProjects();
    if (!stored.persisted) return { problem: "unreadable", version: "" };
    const current = stored.projects.find(item => item.id === id);
    if (!current) return { problem: "missing", version: "" };
    const { name, deploymentTarget } = current;
    const version = targetVersion(deploymentTarget);
    if (!includesWebsite(current)) return { name, version, problem: "mobile" };
    if (deploymentTarget === undefined) {
      const value = readDeploymentTarget(scope);
      return { ...fromDefault(value), name, version, inherited: true };
    }
    return isDeploymentTarget(deploymentTarget) ? { name, version, target: deploymentTarget }
      : { name, version, problem: "invalid" };
  }

  function refresh(next = read(), message = "") {
    setSaved(old => next.problem === "unreadable" && old ? { ...old, problem: next.problem } : next);
    setFeedback(message);
    setRetry(undefined);
  }

  const refreshChangedTarget = useEffectEvent(() => {
    const next = read();
    // The project list is one storage entry. A chat save or an edit to a
    // different project must not dismiss this project's retry action.
    if (saved && next.version === saved.version && next.target === saved.target
      && next.problem === saved.problem && next.canImport === saved.canImport) {
      if (next.name !== saved.name) setSaved(next);
      return;
    }
    refresh(next);
  });

  useLayoutEffect(() => {
    const key = deploymentKeyFor(scope);
    refresh();
    function sync(event: StorageEvent) {
      if (event.key === null || event.key === key || event.key === (id ? scope : legacyDeploymentKey)) refreshChangedTarget();
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [scope, id]);

  function change(value: string, importing = false) {
    if (!saved || !isDeploymentTarget(value)) return;
    const latest = read();
    if (latest.problem && latest.problem !== "invalid") return refresh(latest);
    if (saved.version !== latest.version || latest.target !== saved.target) {
      return refresh(latest, "The target changed. Check the latest choice.");
    }
    if (value === latest.target && !importing) return refresh(latest);
    try {
      if (project) {
        const updated = saveBuildSettings(project.id, { deploymentTarget: value, previous: latest.version });
        project.onSaved(updated);
      } else if (!saveDeploymentTarget(scope, latest.version, value)) {
        return refresh(read(), "Check the latest setting before saving.");
      }
      refresh(read(), project ? "Saved for this project." : "Saved for new website builds.");
    } catch {
      setRetry(value);
      setFeedback("Couldn’t save " + deploymentTargets[value] + ".");
    }
  }

  function returnFocus() {
    requestAnimationFrame(() => {
      if (document.activeElement === document.body || document.activeElement?.tagName === "DIALOG") {
        field.current?.querySelector<HTMLButtonElement>("#deployment-target:enabled")?.focus({ preventScroll: true });
      }
    });
  }

  const problem = saved?.problem;
  const disabled = !saved || (!!problem && problem !== "invalid");
  const message = problem === "missing" ? "Project unavailable. Check your project list."
    : problem === "mobile" ? "Add Web to this project to choose a hosting target."
    : problem === "unreadable" ? "Couldn’t read the target. Check browser storage."
    : feedback || (problem === "invalid" ? "Invalid saved target. Choose a replacement."
      : saved?.inherited ? "Using your default for new websites."
      : saved?.canImport ? "A previous browser setting is available." : "");

  return <div className="deployment-editor" ref={field}>
    {project && <p className="deployment-project">{saved?.name}</p>}
    <div className="settings-detail-field">
      <label htmlFor="deployment-target">Target</label>
      <div className="settings-detail-select deployment-target-select" onMouseDown={event => {
        // Keep the dialog focused until a touch-generated click reaches the option.
        if (event.target instanceof Element && event.target.closest('[role="option"]')) event.preventDefault();
      }}>
        <AppSelect id="deployment-target" label="Deployment target" value={saved?.target ?? ""} disabled={disabled}
          describedBy="deployment-target-description deployment-result" onChange={value => change(value)} options={[
            ...(!saved?.target ? [{ value: "", disabled: true, label: !saved ? "Loading preference…"
              : disabled ? "Unavailable" : "Choose a target" }] : []),
            ...Object.entries(deploymentTargets).map(([value, label]) => ({ value, label })),
          ]} />
      </div>
    </div>
    <div className="deployment-result">
      <span role="status" id="deployment-result" className="settings-detail-feedback">{message}</span>
      {retry || problem === "unreadable" || problem === "missing" ?
        <button type="button" className="secondary" onClick={() => {
          if (retry) change(retry, true);
          else refresh();
          returnFocus();
        }}>Retry</button>
        : saved?.canImport && !problem && <button type="button" className="secondary" onClick={() => {
          const value = previousDeploymentTarget();
          if (value) change(value, true);
          else refresh();
          returnFocus();
        }}>Import</button>}
    </div>
  </div>;
}
