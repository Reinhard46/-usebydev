"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Check, ShieldCheck } from "lucide-react";
import { useAccountSession } from "../../auth/client";
import AppSelect from "../../ui/app-select";
import { targets, toggleTargetSelection, type Project, type Target } from "../../build/project-data";
import { useProjectStorage } from "../../build/project-scope";
import SettingSwitch from "../setting-switch";
import { settingsPageLabels } from "../settings-pages";
import { incompatibleTargets, selectionVersion, type PlatformSelection } from "./platforms";
import {
  backendOptions, defaultStack, isBackendPreference, isStackPreferences, readPreferences,
  savePreferences, stackKeyFor, stackPreferencesKey, type StackPreferences,
} from "./preferences";
import "../settings-detail.css";
import "./stacks-settings.css";

export type ProjectStackSelection = { id: string; onSaved: (project: Project) => void };

const stackGroups: { id: string; heading: string; platforms: readonly Target[]; description: string }[] = [
  { id: "web", heading: "Web & desktop", platforms: ["web", "desktop"], description: "Website plans use the stack above. The preview can export plain HTML, CSS and JavaScript." },
  { id: "native", heading: "Native mobile", platforms: ["ios", "android"], description: "SwiftUI and Jetpack Compose are the platform-specific planning presets." },
  { id: "cross-platform", heading: "Cross-platform mobile", platforms: ["native"], description: "React Native is the planning preset for a shared iOS and Android app." },
];

type Field = "backend" | "quality" | "defaults";
type Feedback = { field: Field; message: string; retry?: () => void };
type Snapshot = {
  preferences: StackPreferences;
  platforms?: PlatformSelection;
  problem?: "missing" | "unreadable" | "invalid";
  canImport?: boolean;
};

function AccountUnavailable() {
  const session = useAccountSession();
  return <section className="appearance-card" role="alert">
    <p>We couldn’t confirm your account. Check it before changing build defaults.</p>
    <button type="button" className="secondary" onClick={() => void session.refetch()}>Retry</button>
  </section>;
}

export default function StacksSettings({ projectStack }: { projectStack?: ProjectStackSelection }) {
  const { projectStorageKey } = useProjectStorage();
  return <main className="appearance-page settings-detail-page stacks-settings" aria-labelledby="stacks-title">
    <header className="appearance-heading">
      <h1 id="stacks-title">{settingsPageLabels.stacks}</h1>
      <p>{projectStack ? "Changes apply to future plans in this project. Earlier plans stay the same."
        : "Backend and quality settings apply to new projects in this browser. Open a project to change its own settings."}</p>
    </header>
    {projectStorageKey ? <DefaultsEditor key={projectStack?.id} scope={projectStorageKey} projectStack={projectStack} />
      : <AccountUnavailable />}
  </main>;
}

function DefaultsEditor({ scope, projectStack }: { scope: string; projectStack?: ProjectStackSelection }) {
  const { loadProjects, saveBuildSettings } = useProjectStorage();
  const id = projectStack?.id;
  const [snapshot, setSnapshot] = useState<Snapshot>({ preferences: defaultStack, problem: "unreadable" });
  const [resetting, setResetting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const [platformError, setPlatformError] = useState<Target>();

  function refresh() {
    setFeedback(undefined);
    setPlatformError(undefined);
    setResetting(false);
    if (id) {
      const stored = loadProjects();
      const project = stored.projects.find(item => item.id === id);
      if (!stored.persisted || !project) {
        setSnapshot(previous => ({ ...previous, problem: stored.persisted ? "missing" : "unreadable" }));
        return;
      }
      const { target, targets, stackPreferences } = project;
      const invalid = stackPreferences !== undefined && !isStackPreferences(stackPreferences);
      setSnapshot({ platforms: { target, targets }, preferences: invalid ? defaultStack : stackPreferences ?? defaultStack,
        problem: invalid ? "invalid" : undefined });
      return;
    }
    const saved = readPreferences(stackKeyFor(scope));
    if (saved.value) {
      setSnapshot({ preferences: saved.value,
        canImport: readPreferences(stackPreferencesKey).state === "ready" });
    } else {
      const reason = saved.state === "invalid" ? "invalid" : "unreadable";
      setSnapshot(previous => ({ ...previous, problem: reason }));
    }
  }

  useLayoutEffect(() => {
    refresh();
    function sync(event: StorageEvent) {
      if (event.key === null || event.key === (id ? scope : stackKeyFor(scope)) || (!id && event.key === stackPreferencesKey)) refresh();
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [id, scope]);

  const { preferences, problem, platforms } = snapshot;
  const blocked = problem === "missing" || problem === "unreadable";

  function changePlatform(next: PlatformSelection) {
    if (!projectStack || !platforms || blocked) return;
    try {
      const saved = saveBuildSettings(projectStack.id, { platforms: next, previous: selectionVersion(platforms) });
      setPlatformError(undefined);
      setSnapshot(previous => ({ ...previous, platforms: next }));
      projectStack.onSaved(saved);
    } catch {
      refresh();
      setPlatformError(next.target);
    }
  }

  function save(field: Field, patch: Partial<StackPreferences>, reset = false) {
    try {
      if (projectStack) {
        const saved = saveBuildSettings(projectStack.id, { preferences: patch, reset });
        projectStack.onSaved(saved);
      } else savePreferences(scope, patch, reset);
      refresh();
      setFeedback({ field, message: projectStack ? "Saved for this project." : "Saved for new projects." });
    } catch {
      refresh();
      if (!reset) setFeedback({ field, message: "Couldn’t save.", retry: () => save(field, patch) });
      else setFeedback({ field, message: "Couldn’t reset. Check browser storage." });
    }
  }

  function copyDefaults() {
    const source = readPreferences(id ? stackKeyFor(scope) : stackPreferencesKey);
    if (!source.value || (!id && source.state !== "ready")) {
      setFeedback({ field: "defaults", message: "Defaults unavailable.", retry: copyDefaults });
      return;
    }
    save("defaults", source.value);
  }

  function retryField(field: Field, action: () => void) {
    action();
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      const selector = field === "backend" ? "#preferred-backend" : field === "quality" ? '[role="switch"]' : ".stack-copy";
      document.querySelector<HTMLElement>(".stacks-settings " + selector)?.focus({ preventScroll: true });
    });
  }

  // If the read failed during an edit, keep its single retry next to the control.
  const retryInline = problem === "unreadable" && feedback?.retry;
  function status(field: Field) {
    const item = feedback?.field === field ? feedback : undefined;
    const retry = problem && !retryInline ? undefined : item?.retry;
    return <span className="settings-detail-feedback stack-feedback" role="status">
      {retry && retryInline ? "Can’t read settings." : item?.message}
      {retry && <button type="button" className="secondary" onClick={() => retryField(field, retry)}>Retry</button>}
    </span>;
  }

  return <>
    {problem && !retryInline && <section className="appearance-card stacks-card">
      <p role="alert">{problem === "missing" ? "This project is no longer saved. Changes are disabled."
        : problem === "unreadable" ? "Couldn’t read the saved settings. Check browser storage and retry."
        : "The saved backend or strict mode is invalid. Retry or reset these two settings."}</p>
      <div className="stack-actions">
        <button type="button" className="secondary" onClick={refresh}>Retry</button>
        {problem === "invalid" && (resetting ? <>
          <button type="button" className="secondary" onClick={() => setResetting(false)}>Cancel</button>
          <button type="button" className="secondary" onClick={() => save("defaults", defaultStack, true)}>Confirm reset</button>
        </> : <button type="button" className="secondary" onClick={() => setResetting(true)}>Reset defaults</button>)}
        {feedback?.field === "defaults" && <span role="status">{feedback.message}</span>}
      </div>
    </section>}
    <Platforms selection={platforms} project={!!projectStack} blocked={blocked} error={platformError}
      dismiss={() => setPlatformError(undefined)} onChange={changePlatform} />
    <section className="appearance-card stacks-card" aria-labelledby="stacks-backend-title">
      <h2 id="stacks-backend-title">Backend</h2>
      <p id="stacks-backend-description">Your preferred runtime for new plans. A backend named in the brief takes priority.</p>
      <div className="settings-detail-field">
        <div><label htmlFor="preferred-backend">Preferred backend</label>{status("backend")}</div>
        <div className="settings-detail-select" onMouseDown={event => {
          // A tap can focus the enclosing dialog before the option receives its click.
          if ((event.target as Element).closest('[role="option"]')) event.preventDefault();
        }}>
          <AppSelect id="preferred-backend" label="Preferred backend" value={preferences.backend} disabled={!!problem}
            describedBy="stacks-backend-description" withinWorkspace onChange={value => {
              if (isBackendPreference(value)) save("backend", { backend: value });
            }} options={Object.entries(backendOptions).map(([value, label]) => ({ value, label }))} />
        </div>
      </div>
    </section>
    <section className="appearance-card stacks-card" aria-labelledby="stacks-quality-title">
      <h2 id="stacks-quality-title">Build &amp; quality</h2>
      <SettingSwitch label="TypeScript strict mode" description="Include strict type checking in new TypeScript build plans." icon={ShieldCheck}
        checked={preferences.strictTypeScript} onChange={problem ? undefined : checked => save("quality", { strictTypeScript: checked })} />
      {status("quality")}
      {(!problem || retryInline) && (projectStack || snapshot.canImport) && <>
        <p>{projectStack ? "Copy the backend and strict mode from your new-project settings."
          : "Older defaults in this browser have no recorded owner. Import them only if they’re yours."}</p>
        <div className="stack-actions">
          <button className="secondary stack-copy" type="button" disabled={!!problem} onClick={copyDefaults}>
            {projectStack ? "Apply new-project defaults" : "Import previous defaults"}
          </button>
          {status("defaults")}
        </div>
      </>}
    </section>
  </>;
}

function Platforms({ selection, project, error, blocked, dismiss, onChange }: {
  selection?: PlatformSelection;
  project: boolean;
  error?: Target;
  blocked: boolean;
  dismiss: () => void;
  onChange: (next: PlatformSelection) => void;
}) {
  const [confirm, setConfirm] = useState<Target>();
  const buttons = useRef(new Map<Target, HTMLButtonElement>());
  const current = selection?.targets ?? (selection ? [selection.target] : []);
  const version = selection && selectionVersion(selection);

  useLayoutEffect(() => { setConfirm(undefined); }, [version, blocked]);

  function cancel(id: Target) {
    setConfirm(undefined);
    dismiss();
    buttons.current.get(id)?.focus({ preventScroll: true });
  }

  function apply(id: Target) {
    cancel(id);
    onChange({ target: id, targets: current.includes(id) ? current : toggleTargetSelection(current, id) });
  }

  return stackGroups.map(group => <section key={group.id} className="appearance-card stacks-card" aria-labelledby={"stacks-" + group.id + "-title"}>
    <h2 id={"stacks-" + group.id + "-title"}>{group.heading}</h2>
    <ul className="stacks-list">
      {targets.filter(({ id }) => group.platforms.includes(id)).map(({ id, name, stack, icon: Icon }) => {
        const active = selection?.target === id && current.includes(id);
        const replaces = incompatibleTargets(current, id).map(key => targets.find(t => t.id === key)?.name).join(" and ");
        return <li className="stacks-row" data-platform={id} key={id} onKeyDown={event => {
          if (event.key !== "Escape" || (confirm !== id && error !== id)) return;
          event.preventDefault();
          event.stopPropagation();
          cancel(id);
        }}>
          <span className="stacks-icon" aria-hidden="true"><Icon size={18} /></span>
          <span className="stacks-row-label"><strong>{name}</strong><small>{stack}</small></span>
          <span className="stacks-locked">Fixed stack</span>
          {project && <>
            <button type="button" className={active ? "secondary stacks-selected" : "secondary"}
              ref={button => { if (button) buttons.current.set(id, button); else buttons.current.delete(id); }}
              aria-pressed={active} aria-disabled={active || blocked} aria-describedby={"stack-result-" + id}
              aria-label={active ? name + " is primary" : "Use " + name + " as primary target"} onClick={() => {
                if (blocked || active) return;
                dismiss();
                if (replaces) setConfirm(id);
                else apply(id);
              }}>
              {active ? <><Check size={14} aria-hidden="true" />Primary</> : "Use stack"}
            </button>
            <div className="stack-result" id={"stack-result-" + id} aria-live="polite">
              {blocked ? null : error === id ? <>
                <span>Couldn’t save.</span>
                <button className="secondary" type="button" onClick={() => { dismiss(); if (replaces) setConfirm(id); else apply(id); }}>Retry</button>
                <button className="secondary" type="button" onClick={() => cancel(id)}>Discard</button>
              </> : confirm === id ? <>
                <span>Replace {replaces}?</span>
                <button className="secondary" type="button" onClick={() => cancel(id)}>Cancel</button>
                <button className="secondary" type="button" onClick={() => apply(id)}>Replace</button>
              </> : active ? <span>{name} is primary.</span> : replaces ? <span>Replaces {replaces}.</span> : null}
            </div>
          </>}
        </li>;
      })}
    </ul>
    <p>{group.description}</p>
  </section>);
}
