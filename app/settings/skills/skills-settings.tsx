"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { Plus, ScrollText } from "lucide-react";
import AppSelect from "../../ui/app-select";
import { useProjectStorage } from "../../build/project-scope";
import type { Project } from "../../build/project-data";
import { emptySkills, listProjectSkills, setSkillEnabled } from "../../build/project-skills";
import type { ProjectSkills } from "../../build/project-skills";
import NotificationSwitchToast from "../notification-switch-toast";
import type { PreferenceConfirmation } from "../notification-switch-toast";
import SettingSwitch from "../setting-switch";
import "../settings-detail.css";
import "./skills-settings.css";

type SkillFields = Pick<ProjectSkills["custom"][number], "name" | "instructions">;
type SkillAction = { type: "add" } | { type: "edit" | "delete"; id: string };
type Feedback = { message: string; target: string };

export default function SkillsSettings({ projects, initialProjectId, startAdding, onProjectsChange }: {
  projects?: Project[];
  initialProjectId?: string;
  startAdding: boolean;
  onProjectsChange: (projects: Project[]) => void;
}) {
  const projectFieldId = useId();
  const [selection, setSelection] = useState(initialProjectId);
  const availableProjects = projects ?? [];
  const project = availableProjects.find(({ id }) => id === selection) ?? availableProjects[0];

  return <main className="appearance-page settings-detail-page" aria-labelledby="skills-title">
    <header className="appearance-heading">
      <h1 id="skills-title">Skills</h1>
      <p>Choose which instructions to include in new build plans for the selected project.</p>
    </header>
    {project ? <>
      <div className="appearance-card skills-project-picker">
        <label htmlFor={projectFieldId}>Project</label>
        <div className="settings-detail-select">
          <AppSelect id={projectFieldId} label="Project" value={project.id} onChange={setSelection} withinWorkspace options={availableProjects.map(({ id, name }) => ({
            value: id, label: availableProjects.some((other) => other.id !== id && other.name === name) ? `${name} · ${id.slice(-6)}` : name,
          }))} />
        </div>
      </div>
      <SkillsEditor key={project.id} project={project} startAdding={startAdding && project.id === initialProjectId}
        onProjectsChange={onProjectsChange} />
    </> : <section className="appearance-card skills-settings-card" aria-labelledby="skills-project-title" aria-busy={!projects}>
      <h2 id="skills-project-title">Project</h2>
      {projects ? <>
        <p>Create a project in Build to start using skills.</p>
        <Link href="/build" className="secondary">Open Build</Link>
      </> : <p role="status">Loading projects…</p>}
    </section>}
  </main>;
}

function SkillForm({ skill, feedback, onSave, onCancel }: {
  skill?: SkillFields;
  feedback: string;
  onSave: (fields: SkillFields) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const nameField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameField.current?.focus();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave({
      name: String(data.get("name") ?? "").trim(),
      instructions: String(data.get("instructions") ?? "").trim(),
    });
  }

  return <form className="skill-form" onSubmit={submit} noValidate>
    <label htmlFor={`${id}-name`}>Skill name</label>
    <input ref={nameField} id={`${id}-name`} name="name" maxLength={60} defaultValue={skill?.name} required />
    <label htmlFor={`${id}-instructions`}>Instructions</label>
    <textarea id={`${id}-instructions`} name="instructions" maxLength={600} rows={4} defaultValue={skill?.instructions} required />
    <p className="settings-detail-feedback skill-save-feedback" role="alert">{feedback}</p>
    <div className="skill-form-actions">
      <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
      <button type="submit" className="secondary">{skill ? "Save changes" : "Save skill"}</button>
    </div>
  </form>;
}

function SkillsEditor({ project, startAdding, onProjectsChange }: {
  project: Project;
  startAdding: boolean;
  onProjectsChange: (projects: Project[]) => void;
}) {
  const { loadProjects, saveProject } = useProjectStorage();
  const [action, setAction] = useState<SkillAction | undefined>(startAdding ? { type: "add" } : undefined);
  const [feedback, setFeedback] = useState<Feedback>();
  const [confirmations, setConfirmations] = useState<PreferenceConfirmation[]>([]);
  const nextConfirmation = useRef(0);
  const toastList = useRef<HTMLUListElement>(null);
  const latestConfirmationId = confirmations.at(-1)?.id;
  const addButton = useRef<HTMLButtonElement>(null);
  const originButton = useRef<HTMLButtonElement>(null);
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const skills = project.skills ?? emptySkills;
  const customIds = new Set(skills.custom.map(({ id }) => id));
  const allSkills = listProjectSkills(skills);

  useEffect(() => {
    if (action?.type === "delete") cancelDelete.current?.focus();
  }, [action]);

  useLayoutEffect(() => {
    const list = toastList.current;
    if (list && latestConfirmationId !== undefined) list.scrollTop = list.scrollHeight;
  }, [latestConfirmationId]);

  const dismissConfirmation = useCallback((id: number) => {
    setConfirmations((items) => items.filter((item) => item.id !== id));
  }, []);

  function updateSkills(target: string, change: (current: ProjectSkills) => ProjectSkills | string, successMessage?: string) {
    const current = loadProjects().projects.find(({ id }) => id === project.id);
    if (!current) {
      setFeedback({ target, message: "This project is unavailable in this browser." });
      return;
    }
    const next = change(current.skills ?? emptySkills);
    if (typeof next === "string") {
      setFeedback({ target, message: next });
      return;
    }
    const saved = saveProject({ ...current, skills: next });
    onProjectsChange(saved.projects);
    const message = saved.persisted ? successMessage : "This browser could only keep the change for this tab.";
    setFeedback(message ? { target, message } : undefined);
    return saved;
  }

  function openAction(next: SkillAction, button: HTMLButtonElement) {
    originButton.current = button;
    setFeedback(undefined);
    setAction(next);
  }

  function closeAction(deleted = false) {
    setAction(undefined);
    requestAnimationFrame(() => {
      const origin = originButton.current;
      (deleted || !origin?.isConnected ? addButton.current : origin)?.focus({ preventScroll: true });
    });
  }

  function cancelAction() {
    setFeedback(undefined);
    closeAction();
  }

  function saveSkill(fields: SkillFields, skillId?: string) {
    const target = skillId ?? "add";
    if (!fields.name || !fields.instructions) {
      setFeedback({ target, message: "Enter a name and instructions." });
      return;
    }
    if (updateSkills(target, (current) => {
      if (skillId && !current.custom.some(({ id }) => id === skillId)) return "This skill is no longer available.";
      if (listProjectSkills(current).some(({ id, name }) => id !== skillId && name.toLowerCase() === fields.name.toLowerCase())) {
        return "A skill with that name already exists.";
      }
      const custom = skillId
        ? current.custom.map((skill) => skill.id === skillId ? { ...skill, ...fields } : skill)
        : [...current.custom, { id: crypto.randomUUID(), ...fields }];
      return { ...current, custom };
    }, skillId ? "Changes saved." : "Skill added.")) closeAction();
  }

  function deleteSkill(skillId: string) {
    if (updateSkills("custom", (current) => ({
      custom: current.custom.filter(({ id }) => id !== skillId),
      disabled: current.disabled.filter((id) => id !== skillId),
    }), "Skill deleted.")) closeAction(true);
  }

  function renderSwitch({ id, name, instructions, enabled }: typeof allSkills[number]) {
    return <SettingSwitch label={name} description={instructions} icon={ScrollText} checked={enabled} showState
      onChange={(on, trigger) => {
        const saved = updateSkills(id, (current) => listProjectSkills(current).some((skill) => skill.id === id)
          ? setSkillEnabled(current, id, on)
          : "This skill is no longer available.");
        if (!saved?.persisted) return;
        const confirmation = { id: ++nextConfirmation.current, label: name, message: on ? "Turned on" : "Turned off", trigger };
        setConfirmations((items) => [...items, confirmation]);
      }} />;
  }

  function feedbackFor(target: string) {
    return feedback?.target === target ? feedback.message : "";
  }

  return <>
    <section className="appearance-card skills-settings-card" aria-labelledby="custom-skills-title" onKeyDown={(event) => {
      if (!action || event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      cancelAction();
    }}>
      <div className="skills-settings-heading">
        <h2 id="custom-skills-title">Custom skills</h2>
        <button ref={addButton} type="button" className="secondary" hidden={action?.type === "add"}
          onClick={(event) => openAction({ type: "add" }, event.currentTarget)}>
          <Plus size={16} aria-hidden="true" />Add skill
        </button>
      </div>
      {action?.type === "add" ? <SkillForm feedback={feedbackFor("add")} onSave={saveSkill} onCancel={cancelAction} />
        : customIds.size === 0 && <p>No custom skills yet. Add an instruction to use in this project’s plans.</p>}
      <p className="settings-detail-feedback skill-save-feedback" role="status">
        {feedbackFor("custom") || (action?.type !== "add" ? feedbackFor("add") : "")}
      </p>
      {customIds.size > 0 && <ul className="skills-list">
        {allSkills.filter(({ id }) => customIds.has(id)).map((skill) => {
          const currentAction = action && "id" in action && action.id === skill.id ? action.type : undefined;
          return <li key={skill.id}>
            <div className="skill-row" hidden={currentAction === "edit"}>
              {renderSwitch(skill)}
              <div className="skill-row-actions">
                <button className="secondary" type="button" aria-label={`Edit ${skill.name}`}
                  onClick={(event) => openAction({ type: "edit", id: skill.id }, event.currentTarget)}>Edit</button>
                <button className="secondary" type="button" aria-label={`Delete ${skill.name}`}
                  onClick={(event) => openAction({ type: "delete", id: skill.id }, event.currentTarget)}>Delete</button>
              </div>
            </div>
            {currentAction === "edit" && <SkillForm skill={skill} feedback={feedbackFor(skill.id)}
              onSave={(fields) => saveSkill(fields, skill.id)} onCancel={cancelAction} />}
            {currentAction === "delete" && <div className="skill-delete-confirm" role="group" aria-label={`Confirm deletion of ${skill.name}`}>
              <p>Delete “{skill.name}” from this project?</p>
              <div className="skill-form-actions">
                <button ref={cancelDelete} className="secondary" type="button" onClick={cancelAction}>Cancel</button>
                <button className="secondary" type="button" onClick={() => deleteSkill(skill.id)}>Delete skill</button>
              </div>
            </div>}
            {currentAction !== "edit" && <p className="settings-detail-feedback skill-save-feedback" role="status">{feedbackFor(skill.id)}</p>}
          </li>;
        })}
      </ul>}
    </section>
    <section className="appearance-card skills-settings-card" aria-labelledby="built-in-skills-title">
      <h2 id="built-in-skills-title">Built-in skills</h2>
      <ul className="skills-list">
        {allSkills.filter(({ id }) => !customIds.has(id)).map((skill) => <li key={skill.id}>
          {renderSwitch(skill)}
          <p className="settings-detail-feedback skill-save-feedback" role="status">{feedbackFor(skill.id)}</p>
        </li>)}
      </ul>
    </section>
    <ul ref={toastList} className="notification-switch-toasts skills-switch-toasts" aria-label="Skill confirmations"
      aria-live="polite" aria-relevant="additions">
      {confirmations.map((confirmation) => <NotificationSwitchToast key={confirmation.id} confirmation={confirmation}
        onDismiss={dismissConfirmation} />)}
    </ul>
  </>;
}
