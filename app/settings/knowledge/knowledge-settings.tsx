"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { BookOpen, BrainCircuit, Pencil, Plus, Trash2 } from "lucide-react";
import AppSelect from "../../ui/app-select";
import { emptyKnowledge, loadProjects, saveProject } from "../../build/project-data";
import type { Project, ProjectKnowledge } from "../../build/project-data";
import SettingSwitch from "../setting-switch";
import "../settings-detail.css";
import "./knowledge-settings.css";

export default function KnowledgeSettings({ projects, initialProjectId, startAdding, onProjectsChange }: {
  projects?: Project[];
  initialProjectId?: string;
  startAdding: boolean;
  onProjectsChange: (projects: Project[]) => void;
}) {
  const [selection, setSelection] = useState(initialProjectId);
  const project = projects?.find(({ id }) => id === (selection ?? projects[0]?.id));

  return <main className="appearance-page settings-detail-page" aria-labelledby="knowledge-title">
    <header className="appearance-heading">
      <h1 id="knowledge-title">Knowledge</h1>
      <p>Save requirements and decisions for new build plans.</p>
    </header>
    <section className="appearance-card" aria-labelledby="knowledge-project-title">
      <h2 id="knowledge-project-title">Project knowledge</h2>
      {projects?.length ? <>
        <div className="settings-detail-field">
          <label htmlFor="knowledge-project">Project</label>
          <div className="settings-detail-select">
            <AppSelect id="knowledge-project" label="Project" value={project?.id ?? ""} onChange={setSelection} options={[
              ...(!project ? [{ value: "", label: "Choose a project", disabled: true }] : []),
              ...projects.map(({ id, name }) => ({
                value: id, label: projects.some((other) => other.id !== id && other.name === name) ? `${name} · ${id.slice(-6)}` : name,
              })),
            ]} />
          </div>
        </div>
        {!project && <p role="status">The project from this link is unavailable in this browser.</p>}
      </> : projects && (selection ? <p>This project is unavailable in this browser.</p>
        : <p>Open <Link className="knowledge-build-link" href="/build">Build</Link> to create a project before adding knowledge.</p>)}
    </section>
    {project && <KnowledgeEditor key={project.id} project={project}
      startAdding={startAdding && project.id === initialProjectId} onProjectsChange={onProjectsChange} />}
  </main>;
}

export function KnowledgeEditor({ project, startAdding = false, onProjectsChange }: {
  project: Project;
  startAdding?: boolean;
  onProjectsChange: (projects: Project[]) => void;
}) {
  const [editing, setEditing] = useState<string | undefined>(startAdding ? "" : undefined);
  const [draft, setDraft] = useState("");
  const [removing, setRemoving] = useState<string>();
  const [feedback, setFeedback] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const knowledge = project.knowledge ?? emptyKnowledge;

  useEffect(() => {
    if (editing !== undefined) field.current?.focus();
  }, [editing]);

  function edit(id: string, text = "") {
    setEditing(id);
    setDraft(text);
    setRemoving(undefined);
    setFeedback("");
  }

  function closeEditor() {
    setEditing(undefined);
    setDraft("");
    requestAnimationFrame(() => addButton.current?.focus({ preventScroll: true }));
  }

  function update(change: (current: ProjectKnowledge | undefined) => ProjectKnowledge | undefined, message: string) {
    const latest = loadProjects().projects.find(({ id }) => id === project.id);
    if (!latest) {
      setFeedback("This project is unavailable in this browser.");
      return false;
    }
    const next = change(latest.knowledge);
    if (!next) {
      setFeedback("This note is no longer in the project.");
      return false;
    }
    const saved = saveProject({ ...latest, knowledge: next });
    onProjectsChange(saved.projects);
    setFeedback(saved.persisted ? message : "This browser could only keep the change for this tab.");
    return true;
  }

  function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || editing === undefined) return;
    const id = editing || crypto.randomUUID();
    if (update((current) => {
      if (editing) {
        if (!current?.notes.some((note) => note.id === id)) return;
        return { ...current, notes: current.notes.map((note) => note.id === id ? { ...note, text } : note) };
      }
      return { enabled: current?.enabled ?? true, notes: [...(current?.notes ?? []), { id, text }] };
    }, editing ? "Changes saved." : "Knowledge added.")) closeEditor();
  }

  return <section className="appearance-card knowledge-notes" aria-labelledby="knowledge-notes-title">
    <div className="knowledge-notes-heading">
      <h2 id="knowledge-notes-title">Knowledge notes</h2>
      {editing === undefined && <button ref={addButton} type="button" className="secondary" onClick={() => edit("")}>
        <Plus size={16} aria-hidden="true" />Add knowledge
      </button>}
    </div>
    <SettingSwitch label="Project memory" description="Use enabled notes in new build plans." icon={BrainCircuit} checked={knowledge.enabled}
      onChange={(enabled) => update((current) => ({ ...(current ?? emptyKnowledge), enabled }), enabled ? "Project memory is on." : "Project memory is off.")} />
    {editing !== undefined && <form className="knowledge-note-form" onSubmit={saveNote}>
      <label htmlFor="knowledge-note">{editing ? "Edit knowledge note" : "New knowledge note"}</label>
      <textarea ref={field} id="knowledge-note" required rows={4} maxLength={600} value={draft} onChange={(event) => setDraft(event.target.value)} />
      <div className="knowledge-note-actions">
        <button type="button" className="secondary" onClick={closeEditor}>Cancel</button>
        <button type="submit" className="secondary" disabled={!draft.trim()}>Save note</button>
      </div>
    </form>}
    {knowledge.notes.length > 0 ? <ul className="knowledge-note-list" aria-label="Saved knowledge notes">
      {knowledge.notes.map((note, index) => <li key={note.id} className="knowledge-note">
        <p>{note.text}</p>
        <div className="knowledge-note-controls">
          <SettingSwitch label={`Use note ${index + 1}`} icon={BookOpen} checked={note.enabled !== false}
            onChange={(enabled) => update((current) => current && ({
              ...current, notes: current.notes.map((entry) => entry.id === note.id ? { ...entry, enabled } : entry),
            }), enabled ? "Note enabled." : "Note disabled.")} />
          <div className="knowledge-note-actions">
            <button className="icon-button" type="button" aria-label={`Edit note ${index + 1}`} onClick={() => edit(note.id, note.text)}><Pencil size={16} aria-hidden="true" /></button>
            <button className="icon-button" type="button" aria-label={`Delete note ${index + 1}`} onClick={() => { setRemoving(note.id); setEditing(undefined); }}><Trash2 size={16} aria-hidden="true" /></button>
          </div>
        </div>
        {removing === note.id && <div className="knowledge-note-actions" role="group" aria-label="Confirm note deletion">
          <span>Delete this note?</span>
          <button className="secondary" type="button" onClick={() => setRemoving(undefined)}>Cancel</button>
          <button className="secondary" type="button" onClick={() => {
            update((current) => current && ({ ...current, notes: current.notes.filter(({ id }) => id !== note.id) }), "Note deleted.");
            setRemoving(undefined);
            addButton.current?.focus({ preventScroll: true });
          }}>Delete</button>
        </div>}
      </li>)}
    </ul> : editing === undefined && <p>No knowledge yet. Add a note with a project requirement or decision.</p>}
    {feedback && <p className="settings-detail-feedback" role="status">{feedback}</p>}
  </section>;
}
