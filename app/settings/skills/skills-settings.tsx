"use client";

import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { Plus, ScrollText } from "lucide-react";
import { useAccountSession } from "../../auth/client";
import AppSelect from "../../ui/app-select";
import { downloadRecoveryCopy } from "../../build/project-backup";
import { downloadJson, type Project } from "../../build/project-data";
import { useProjectStorage } from "../../build/project-scope";
import {
  emptySkills, isProjectSkills, listProjectSkills, sameSkill, type Skill, type SkillChange,
} from "../../build/project-skills";
import { useTabDraft } from "../knowledge/knowledge-drafts";
import NotificationSwitchToast, { type PreferenceConfirmation } from "../notification-switch-toast";
import SettingSwitch from "../setting-switch";
import SkillForm, { draftId, validDrafts, type Draft, type Drafts } from "./skill-form";
import "../settings-detail.css";
import "./skills-settings.css";

type Props = {
  projects?: Project[];
  initialProjectId?: string;
  startAdding: boolean;
  unreadable: boolean;
  retry: () => void;
  onProjectsChange: (projects: Project[]) => void;
};

function AccountUnavailable() {
  const session = useAccountSession();
  return <div className="appearance-card" role="alert">
    <p>We couldn’t confirm your account. Your projects are hidden until we can check it.</p>
    <button type="button" className="secondary" onClick={() => void session.refetch()}>Retry</button>
  </div>;
}

function Recovery({ project, retry }: { project?: Project; retry: () => void }) {
  const store = useProjectStorage();
  const [failed, setFailed] = useState(false);
  return <section className="appearance-card skills-settings-card">
    <p role="alert">{project ? "This project’s skills need recovery." : "We couldn’t read the projects in this browser."} Your saved data is unchanged.</p>
    <div className="skill-form-actions">
      <button type="button" className="secondary" onClick={() => {
        try {
          if (project) downloadJson({ original: project.skills }, "skills-recovery.json");
          else downloadRecoveryCopy(store);
          setFailed(false);
        } catch { setFailed(true); }
      }}>Download recovery copy</button>
      <button type="button" className="secondary" onClick={retry}>Retry</button>
    </div>
    <p className="skill-save-feedback" role="status">{failed && "Couldn’t download a copy. Check browser storage and retry."}</p>
  </section>;
}

export default function SkillsSettings(props: Props) {
  const { projectStorageKey } = useProjectStorage();
  return <main className="appearance-page settings-detail-page" aria-labelledby="skills-title">
    <header className="appearance-heading">
      <h1 id="skills-title">Skills</h1>
      <p>Choose which instructions to include in new build plans for the selected project.</p>
    </header>
    {!projectStorageKey ? <AccountUnavailable /> : props.unreadable ? <Recovery retry={props.retry} />
      : !props.projects ? <p role="status">Loading projects…</p>
      : <SkillsManager {...props} projects={props.projects} scope={projectStorageKey} />}
  </main>;
}

function SkillsManager({ projects, scope, initialProjectId, startAdding, retry, onProjectsChange }: Props & {
  projects: Project[]; scope: string;
}) {
  const projectFieldId = useId();
  const [remembered, remember] = useTabDraft(JSON.stringify(["skills-project", scope]), "", value => typeof value === "string");
  // Projects load on the client. Resolve the destination once, before storage events can reorder the list.
  const [entry] = useState(() => {
    const query = new URL(window.location.href).searchParams;
    return {
      id: initialProjectId ?? (query.get("project") || remembered || projects[0]?.id),
      add: startAdding || (!initialProjectId && query.get("mode") === "add"),
    };
  });
  const [selection, select] = useState(entry.id);
  const [openAdd, setOpenAdd] = useState(entry.add);
  const project = projects.find(({ id }) => id === selection);

  useLayoutEffect(() => {
    if (!selection && projects.length) select(projects[0].id);
    if (!selection || initialProjectId) return;
    if (selection !== remembered) remember(selection);
    const url = new URL(window.location.href);
    if (url.pathname === "/settings/skills" && (url.searchParams.has("project") || url.searchParams.get("mode") === "add")) {
      url.searchParams.set("project", selection);
      url.searchParams.delete("mode");
      if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url);
    }
  }, [selection, initialProjectId, projects, remembered, remember]);

  if (!selection && !projects.length) return <section className="appearance-card skills-settings-card">
    <h2>Project</h2>
    <p>Create a project in Build to start using skills.</p>
    <Link href="/build" className="secondary">Open Build</Link>
  </section>;

  return <>
    <div className="appearance-card skills-project-picker">
      <label htmlFor={projectFieldId}>Project</label>
      <div className="settings-detail-select">
        <AppSelect id={projectFieldId} label="Project" value={selection ?? ""} withinWorkspace onChange={id => {
          setOpenAdd(false);
          select(id);
          requestAnimationFrame(() => document.getElementById(projectFieldId)?.focus({ preventScroll: true }));
        }} options={[
          ...(!project ? [{ value: selection ?? "", label: "Project unavailable", disabled: true }] : []),
          ...projects.map(({ id, name }) => ({
            value: id, label: projects.some(other => other.id !== id && other.name === name) ? name + " · " + id.slice(-6) : name,
          })),
        ]} />
      </div>
    </div>
    {!project ? <section className="appearance-card skills-settings-card">
      <p role="alert">This project is unavailable. {projects.length ? "Choose another project." : "Open Build to create a project."}</p>
      {!projects.length && <Link href="/build" className="secondary">Open Build</Link>}
    </section> : project.skills !== undefined && !isProjectSkills(project.skills) ? <Recovery key={project.id} project={project} retry={retry} />
      : <SkillsEditor key={project.id} project={project} scope={scope} startAdding={openAdd && project.id === entry.id}
        onProjectsChange={onProjectsChange} />}
  </>;
}

const blank: Draft = { name: "", instructions: "" };
type Notice = { at: string; message: string; retry?: () => void };
type Intent = { enabled: boolean; sequence: number };

function focusNear(control?: HTMLElement | null) {
  if (!control?.isConnected) return;
  control.focus({ preventScroll: true });
  const bounds = control.getBoundingClientRect();
  if (bounds.top < 0 || bounds.bottom > window.innerHeight) control.scrollIntoView({ block: "nearest" });
}

function SkillsEditor({ project, scope, startAdding, onProjectsChange }: Pick<Props, "startAdding" | "onProjectsChange"> & {
  project: Project; scope: string;
}) {
  const { loadProjects, saveSkillChange } = useProjectStorage();
  const skills = project.skills ?? emptySkills;
  const all = listProjectSkills(skills);
  const custom = skills.custom;
  const [drafts, setDrafts, latestDrafts] = useTabDraft<Drafts>(
    JSON.stringify(["skill-drafts", scope, project.id]), { entries: [] }, validDrafts);
  const draft = drafts.entries.find(item => draftId(item) === drafts.active);
  const latest = custom.find(skill => skill.id === draft?.before?.id);
  const conflict = !!draft?.before && (!latest || !sameSkill(latest, draft.before));
  const [deleting, setDeleting] = useState<Skill>();
  const [notice, setNotice] = useState<Notice>();
  const [formError, setFormError] = useState<{ message: string; retry?: boolean }>();
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [confirmation, setConfirmation] = useState<PreferenceConfirmation & { at: string; enabled: boolean }>();
  const sequence = useRef(0);
  const [pending, setPending] = useState(new Map<string, Intent>());
  const intents = useRef(new Map<string, Intent>());
  const controller = useRef<AbortController | null>(null);
  const container = useRef<HTMLElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const focusForm = useRef(false);
  const edits = useRef(new Map<string, HTMLButtonElement>());
  const deleteButton = useRef<HTMLButtonElement | null>(null);
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const focusDelete = useRef(false);

  function updateDraft(next: Draft) {
    const id = draftId(next);
    const entries = latestDrafts.current.entries.filter(item => {
      if (draftId(item) === id) return false;
      if (item.before) return item.name !== item.before.name || item.instructions !== item.before.instructions;
      return !!(item.name || item.instructions);
    });
    setDrafts({ active: id, entries: [...entries, next] });
    setFormError(undefined);
  }

  function open(before?: Skill) {
    if (saving.current) return;
    const saved = latestDrafts.current.entries.find(item => draftId(item) === (before?.id ?? ""));
    focusForm.current = true;
    updateDraft(saved ?? (before ? { before, name: before.name, instructions: before.instructions } : blank));
    setDeleting(undefined);
    setNotice(undefined);
    setConfirmation(undefined);
  }

  // Reveal an explicitly opened editor once, before paint. Restoring a draft or
  // receiving a storage event must never steal focus from the project selector.
  useLayoutEffect(() => {
    if (!focusForm.current || !draft) return;
    focusForm.current = false;
    const form = container.current?.querySelector<HTMLFormElement>(".skill-form");
    form?.querySelector("input")?.focus({ preventScroll: true });
    form?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [draft, drafts]);

  useLayoutEffect(() => {
    const active = new AbortController();
    controller.current = active;
    if (startAdding) open();
    return () => active.abort();
  }, []);

  function close(id: string, focusId = id) {
    setDrafts({ entries: latestDrafts.current.entries.filter(item => draftId(item) !== id) });
    setFormError(undefined);
    requestAnimationFrame(() => {
      if (container.current && !container.current.contains(document.activeElement)) {
        focusNear(edits.current.get(focusId) ?? addButton.current);
      }
    });
  }

  useLayoutEffect(() => {
    if (!deleting) return;
    if (!custom.some(item => sameSkill(item, deleting))) {
      setDeleting(undefined);
      setNotice({ at: custom.some(item => item.id === deleting.id) ? deleting.id : "",
        message: "This skill changed elsewhere. Deletion canceled." });
      focusNear(deleteButton.current?.isConnected ? deleteButton.current : addButton.current);
    } else if (focusDelete.current) {
      focusDelete.current = false;
      focusNear(cancelDelete.current);
    }
  }, [deleting, custom]);

  async function commit(change: SkillChange) {
    const signal = controller.current!.signal;
    try {
      const error = await saveSkillChange(project.id, change, signal);
      if (!signal.aborted) onProjectsChange(loadProjects().projects);
      return { error, aborted: signal.aborted, retry: false };
    } catch {
      return { error: "Couldn’t save. Check browser storage.", aborted: signal.aborted, retry: true };
    }
  }

  async function save(fields: Draft) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setDeleting(undefined);
    const { before, name, instructions } = fields;
    const skill = { id: !conflict && before ? before.id : crypto.randomUUID(), name, instructions };
    const result = await commit(before && !conflict ? { type: "edit", before, skill } : { type: "add", skill });
    if (result.aborted) return;
    saving.current = false;
    setBusy(false);
    if (result.error) {
      setFormError({ message: result.error, retry: result.retry });
      if (!result.retry) focusNear(container.current?.querySelector<HTMLInputElement>(".skill-form input"));
      return;
    }
    const id = draftId(fields);
    close(id);
    setNotice({ at: latest ? id : "", message: before && !conflict ? "Changes saved." : "Skill added." });
  }

  function cancelRemoval() {
    setDeleting(undefined);
    setNotice(undefined);
    focusNear(deleteButton.current);
  }

  async function remove(before: Skill) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    const result = await commit({ type: "delete", before });
    if (result.aborted) return;
    saving.current = false;
    setBusy(false);
    if (result.error) {
      setNotice({ at: before.id, message: result.error, retry: result.retry ? () => remove(before) : undefined });
      return;
    }
    setDeleting(undefined);
    const index = custom.findIndex(item => item.id === before.id);
    const neighbor = custom[index + 1] ?? custom[index - 1];
    const entries = latestDrafts.current.entries.filter(item => draftId(item) !== before.id);
    setDrafts({ ...latestDrafts.current, entries });
    setNotice({ at: neighbor?.id ?? "", message: "Skill deleted." });
    requestAnimationFrame(() => {
      const next = neighbor && edits.current.get(neighbor.id);
      focusNear(next?.closest("[hidden]") ? container.current?.querySelector<HTMLInputElement>(".skill-form input") : next ?? addButton.current);
    });
  }

  const dismiss = useCallback((id: number) => {
    setConfirmation(previous => previous?.id === id ? undefined : previous);
  }, []);

  async function toggle({ id, name }: Pick<Skill, "id" | "name">, enabled: boolean, trigger: HTMLInputElement) {
    const intent = { enabled, sequence: ++sequence.current };
    intents.current.set(id, intent);
    setPending(new Map(intents.current));
    setConfirmation(undefined);
    setNotice(undefined);
    const result = await commit({ type: "toggle", id, enabled });
    if (result.aborted || intents.current.get(id) !== intent) return;
    intents.current.delete(id);
    setPending(new Map(intents.current));
    if (result.error) {
      setNotice({ at: id, message: result.error, retry: result.retry ? () => {
        trigger.focus({ preventScroll: true });
        void toggle({ id, name }, enabled, trigger);
      } : undefined });
    } else if (intent.sequence === sequence.current) {
      setConfirmation({ id: intent.sequence, at: id, enabled, label: name, message: enabled ? "Turned on" : "Turned off", trigger });
    }
  }

  function renderSwitch(skill: typeof all[number]) {
    return <SettingSwitch label={skill.name} description={skill.instructions} icon={ScrollText} showState
      checked={pending.get(skill.id)?.enabled ?? skill.enabled} onChange={(on, trigger) => void toggle(skill, on, trigger)} />;
  }

  function feedback({ id, enabled, name }: typeof all[number]) {
    const status = notice?.at === id ? notice : undefined;
    return <div className="skill-result" aria-live="polite">
      {status ? <div className="skill-save-feedback" role="status">{status.message}
        {status.retry && <button type="button" className="secondary" onClick={status.retry}>Retry</button>}
      </div> : confirmation?.at === id && confirmation.enabled === enabled && confirmation.label === name && <ul className="notification-switch-toasts skills-switch-toasts" aria-label="Skill confirmations">
        <NotificationSwitchToast key={confirmation.id} confirmation={confirmation} onDismiss={dismiss} />
      </ul>}
    </div>;
  }

  const form = draft && <SkillForm key={draftId(draft)} draft={draft} conflict={conflict} latest={latest} pending={busy}
    onChange={updateDraft} onCancel={() => close(draftId(draft))} onSave={save}
    error={formError?.message} retry={formError?.retry} />;
  const customIds = new Set(custom.map(skill => skill.id));
  const orphans = drafts.entries.filter(item => item.before && !customIds.has(item.before.id) && item !== draft);
  return <>
    <section ref={container} className="appearance-card skills-settings-card" aria-labelledby="custom-skills-title"
      onKeyDown={event => {
        if (event.key !== "Escape" || (!deleting && !draft)) return;
        event.preventDefault();
        event.stopPropagation();
        if (busy) return;
        if (deleting) cancelRemoval();
        else if (draft) close(draftId(draft));
      }}>
      <div className="skills-settings-heading">
        <h2 id="custom-skills-title">Custom skills</h2>
        <button ref={addButton} type="button" className="secondary" hidden={!!draft && !draft.before} disabled={busy}
          onClick={() => open()}><Plus size={16} aria-hidden="true" />Add skill</button>
      </div>
      {orphans.map(item => <button key={draftId(item)} className="secondary" type="button"
        onClick={() => open(item.before)}>Review draft for {item.before?.name}</button>)}
      {!latest && form}
      {!draft && !custom.length && <p>No custom skills yet. Add an instruction to use in this project’s plans.</p>}
      <p role="status" className="skill-save-feedback">{notice?.at === "" && notice.message}</p>
      {!!custom.length && <ul className="skills-list">
        {all.filter(skill => customIds.has(skill.id)).map((skill, index) => {
          const { id, name } = skill;
          const editing = latest?.id === id;
          return <li key={id}>
            <div className="skill-row" hidden={editing}>
              {renderSwitch(skill)}
              <div className="skill-row-actions">
                <button className="secondary" type="button" aria-label={"Edit " + name} disabled={busy}
                  ref={button => { if (button) edits.current.set(id, button); else edits.current.delete(id); }}
                  onClick={() => open(custom[index])}>Edit</button>
                <button className="secondary" type="button" aria-label={"Delete " + name} disabled={busy}
                  onClick={event => {
                    focusDelete.current = true;
                    deleteButton.current = event.currentTarget;
                    setDeleting(custom[index]);
                    setNotice(undefined);
                  }}>Delete</button>
              </div>
            </div>
            {editing && form}
            {deleting?.id === id && <div className="skill-delete-confirm" role="group" aria-label={"Confirm deletion of " + name}>
              <p>Delete “{name}” from this project?</p>
              <div className="skill-form-actions">
                <button ref={cancelDelete} className="secondary" type="button" disabled={busy} onClick={cancelRemoval}>Cancel</button>
                <button className="secondary" type="button" disabled={busy} onClick={() => void remove(deleting)}>Delete skill</button>
              </div>
            </div>}
            {!editing && feedback(skill)}
          </li>;
        })}
      </ul>}
    </section>
    <section className="appearance-card skills-settings-card" aria-labelledby="built-in-skills-title">
      <h2 id="built-in-skills-title">Built-in skills</h2>
      <ul className="skills-list">
        {all.filter(skill => !customIds.has(skill.id)).map(skill => <li key={skill.id}>
          {renderSwitch(skill)}
          {feedback(skill)}
        </li>)}
      </ul>
    </section>
  </>;
}
