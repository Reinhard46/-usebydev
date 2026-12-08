"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Plus, ScrollText } from "lucide-react";
import AppSelect from "../../ui/app-select";
import { loadProjects, planOptions, saveProject } from "../../build/project-data";
import type { Project } from "../../build/project-data";
import { emptySkills, listProjectSkills, setSkillEnabled } from "../../build/project-skills";
import SettingSwitch from "../setting-switch";
import "../settings-detail.css";
import "./skills-settings.css";

export default function SkillsSettings({ projects, initialProjectId, startAdding, onProjectsChange }: {
  projects?: Project[];
  initialProjectId?: string;
  startAdding: boolean;
  onProjectsChange: (projects: Project[]) => void;
}) {
  const [selection, setSelection] = useState(initialProjectId);
  const project = projects?.find(({ id }) => id === (selection ?? projects[0]?.id));
  return <main className="appearance-page settings-detail-page" aria-labelledby="skills-title">
    <header className="appearance-heading">
      <h1 id="skills-title">Skills</h1>
      <p>Choose which instructions are included in new build plans for this project.</p>
    </header>
    <section className="appearance-card" aria-labelledby="skills-project-title">
      <h2 id="skills-project-title">Project</h2>
      {projects?.length ? <div className="settings-detail-field">
        <label htmlFor="skills-project">Project</label>
        <div className="settings-detail-select">
          <AppSelect id="skills-project" label="Project" value={project?.id ?? ""} onChange={setSelection} options={[
            ...(!project ? [{ value: "", label: "Choose a project", disabled: true }] : []),
            ...projects.map(({ id, name }) => ({
              value: id, label: projects.some((other) => other.id !== id && other.name === name) ? `${name} · ${id.slice(-6)}` : name,
            })),
          ]} />
        </div>
      </div> : projects && <p>Open a project before adding skills.</p>}
    </section>
    {project && <SkillsEditor key={project.id} project={project}
      startAdding={startAdding && project.id === initialProjectId} onProjectsChange={onProjectsChange} />}
  </main>;
}

function SkillsEditor({ project, startAdding, onProjectsChange }: {
  project: Project;
  startAdding: boolean;
  onProjectsChange: (projects: Project[]) => void;
}) {
  const [adding, setAdding] = useState(startAdding);
  const [feedback, setFeedback] = useState("");
  const nameField = useRef<HTMLInputElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (adding) nameField.current?.focus();
  }, [adding]);

  function updateProject(change: (current: Project) => Project | undefined, message: string) {
    const current = loadProjects().projects.find(({ id }) => id === project.id);
    if (!current) {
      setFeedback("This project is unavailable in this browser.");
      return false;
    }
    const next = change(current);
    if (!next) return false;
    const saved = saveProject(next);
    onProjectsChange(saved.projects);
    setFeedback(saved.persisted ? message : "This browser could only keep the change for this tab.");
    return true;
  }

  function closeEditor() {
    setAdding(false);
    requestAnimationFrame(() => addButton.current?.focus({ preventScroll: true }));
  }

  function addSkill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const instructions = String(data.get("instructions") ?? "").trim();
    if (!name || !instructions) {
      setFeedback("Enter a name and instructions.");
      return;
    }
    if (updateProject((current) => {
      const skills = current.skills ?? emptySkills;
      if (listProjectSkills(skills).some((skill) => skill.name.toLowerCase() === name.toLowerCase())) {
        setFeedback("A skill with that name already exists.");
        return;
      }
      return { ...current, skills: { ...skills, custom: [...skills.custom, { id: crypto.randomUUID(), name, instructions }] } };
    }, "Skill added.")) closeEditor();
  }

  return <>
    <section className="appearance-card skills-settings-card" aria-labelledby="project-skills-title">
      <div className="skills-settings-heading">
        <h2 id="project-skills-title">Project skills</h2>
        {!adding && <button ref={addButton} type="button" className="secondary" onClick={() => { setFeedback(""); setAdding(true); }}>
          <Plus size={16} aria-hidden="true" />Add skill
        </button>}
      </div>
      {adding && <form className="skill-form" onSubmit={addSkill}>
        <label htmlFor="skill-name">Skill name</label>
        <input ref={nameField} id="skill-name" name="name" maxLength={60} required />
        <label htmlFor="skill-instructions">Instructions</label>
        <textarea id="skill-instructions" name="instructions" maxLength={600} rows={4} required />
        <div className="skill-form-actions">
          <button type="button" className="secondary" onClick={closeEditor}>Cancel</button>
          <button type="submit" className="secondary">Save skill</button>
        </div>
      </form>}
      <p className="settings-detail-feedback skill-save-feedback" role="status">{feedback}</p>
      {listProjectSkills(project.skills).map(({ id, name, instructions, enabled }) => <SettingSwitch key={id} label={name}
        description={instructions} icon={ScrollText} checked={enabled} onChange={(on) => updateProject((current) => ({
          ...current, skills: setSkillEnabled(current.skills, id, on),
        }), on ? "Skill enabled." : "Skill disabled.")} />)}
    </section>
    <section className="appearance-card" aria-labelledby="skill-plan-title">
      <h2 id="skill-plan-title">Plan detail</h2>
      <div className="settings-detail-field">
        <label htmlFor="skill-plan-mode">Plan mode</label>
        <div className="settings-detail-select">
          <AppSelect id="skill-plan-mode" label="Plan mode" value={project.planMode ?? ""} onChange={(value) => {
            const option = planOptions.find(({ id }) => id === value);
            if (option) updateProject((current) => ({ ...current, planMode: option.id }), "Plan mode saved.");
            else if (value === "") updateProject((current) => ({ ...current, planMode: undefined }), "Plan mode turned off.");
          }} options={[{ value: "", label: "Off" }, ...planOptions.map(({ id, label }) => ({ value: id, label }))]} />
        </div>
      </div>
    </section>
  </>;
}
