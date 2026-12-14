"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { BookOpen, BrainCircuit, Pencil, Plus, Trash2 } from "lucide-react";
import {
  emptyKnowledge, loadWorkspaceKnowledge, saveWorkspaceKnowledge, workspaceKnowledgeKey,
} from "../../build/knowledge";
import type { KnowledgeNote, ProjectKnowledge } from "../../build/knowledge";
import { loadProjects, saveProject } from "../../build/project-data";
import type { Project } from "../../build/project-data";
import AppSelect from "../../ui/app-select";
import SettingSwitch from "../setting-switch";
import { WorkspaceChatPreferences } from "../workspace-settings";
import type { ChatSettings } from "../workspace-settings";
import "../settings-detail.css";
import "./knowledge-settings.css";

const titleLimit = 120;
const noteLimit = 600;
const emptyDraft = { title: "", text: "" };
type Draft = typeof emptyDraft;
type DraftControl = { value: Draft; onChange: (draft: Draft) => void };

export default function KnowledgeSettings({ projects, initialProjectId, startAdding, chat, onProjectsChange }: {
  projects?: Project[];
  initialProjectId?: string;
  startAdding: boolean;
  chat: ChatSettings;
  onProjectsChange: (projects: Project[]) => void;
}) {
  const scopeId = useId();
  const [selection, setSelection] = useState(initialProjectId ?? "");
  const [draft, setDraft] = useState(emptyDraft);
  const project = projects?.find(({ id }) => id === selection);
  const unavailable = Boolean(selection && !project);

  return <main className="appearance-page settings-detail-page knowledge-page" aria-labelledby="knowledge-title">
    <header className="appearance-heading">
      <h1 id="knowledge-title">Knowledge</h1>
      <p>Give the builder context for your projects. Saved notes are included in new plans in Build and project chat.</p>
    </header>
    <KnowledgeEditor key={selection} project={project} inlineAdd unavailable={unavailable} addDraft={{ value: draft, onChange: setDraft }}
      startAdding={startAdding && selection === initialProjectId} onProjectsChange={onProjectsChange}
      scope={<div className="knowledge-scope">
        <label htmlFor={scopeId}>Save to</label>
        <div className="settings-detail-select">
          <AppSelect id={scopeId} label="Save to" value={selection} describedBy={`${scopeId}-hint`} withinWorkspace onChange={(next) => {
            setSelection(next);
            requestAnimationFrame(() => document.getElementById(scopeId)?.focus({ preventScroll: true }));
          }}
            options={[
              { value: "", label: "Workspace (all projects)" },
              ...(unavailable ? [{ value: selection, label: projects ? "Project unavailable" : "Loading project…", disabled: true }] : []),
              ...(projects ?? []).map(({ id, name }) => ({
                value: id,
                label: projects?.some((other) => other.id !== id && other.name === name) ? `${name} · ${id.slice(-6)}` : name,
              })),
            ]} />
        </div>
        <span id={`${scopeId}-hint`} className="sr-only">
          {selection ? "Project notes are used in the selected project." : "Workspace notes are saved in this browser and used across its projects."}
        </span>
      </div>} />
    <WorkspaceChatPreferences chat={chat} />
  </main>;
}

function KnowledgeForm({ note, savedDraft, autoFocus, disabled, scope, onSave, onCancel }: {
  note?: KnowledgeNote;
  savedDraft?: DraftControl;
  autoFocus?: boolean;
  disabled?: boolean;
  scope?: ReactNode;
  onSave: (entry: { title?: string; text: string }) => boolean;
  onCancel?: () => void;
}) {
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [localDraft, setLocalDraft] = useState({ title: note?.title ?? "", text: note?.text ?? "" });
  const draft = savedDraft?.value ?? localDraft;
  const setDraft = savedDraft?.onChange ?? setLocalDraft;

  useEffect(() => {
    if (autoFocus && !disabled) field.current?.focus();
  }, [autoFocus, disabled]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.text.trim();
    if (disabled || !text || !onSave({ title: draft.title.trim() || undefined, text })) return;
    setDraft(emptyDraft);
    field.current?.focus({ preventScroll: true });
  }

  return <form className="knowledge-note-form" onSubmit={submit} onKeyDown={(event) => {
    if (event.key === "Escape" && onCancel) {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }
  }}>
    <label className="sr-only" htmlFor={`${id}-title`}>Title (optional)</label>
    <input id={`${id}-title`} type="text" placeholder="Title (optional) · e.g. Design guidelines"
      maxLength={titleLimit} value={draft.title} disabled={disabled} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
    <label className="sr-only" htmlFor={`${id}-note`}>{note ? "Edit knowledge note" : "Knowledge note"}</label>
    <textarea ref={field} id={`${id}-note`} required rows={4} maxLength={noteLimit} disabled={disabled}
      placeholder="For example, use plain language, put the most important action first, and include a keyboard-friendly way to complete it."
      value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} />
    <div className="knowledge-form-footer">
      {scope}
      <div className="knowledge-note-actions">
        {onCancel && <button type="button" className="secondary" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="secondary" disabled={disabled || !draft.text.trim()}>
          {note ? "Save changes" : "Add to knowledge"}
        </button>
      </div>
    </div>
  </form>;
}

export function KnowledgeEditor({ project, inlineAdd, startAdding, unavailable, scope, addDraft, onProjectsChange }: {
  project?: Project;
  inlineAdd?: boolean;
  startAdding?: boolean;
  unavailable?: boolean;
  scope?: ReactNode;
  addDraft?: DraftControl;
  onProjectsChange: (projects: Project[]) => void;
}) {
  const id = useId();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string>();
  const [removing, setRemoving] = useState<string>();
  const [feedback, setFeedback] = useState("");
  const [workspace, setWorkspace] = useState<ProjectKnowledge>();
  const [loadFailed, setLoadFailed] = useState(false);
  const originButton = useRef<HTMLButtonElement>(null);
  const notesTitle = useRef<HTMLHeadingElement>(null);
  const confirmCancel = useRef<HTMLButtonElement>(null);
  const knowledge = project ? project.knowledge ?? emptyKnowledge : workspace;
  const disabled = unavailable || !knowledge || (!project && loadFailed);

  useEffect(() => {
    if (project || unavailable) return;

    function load() {
      try {
        setWorkspace(loadWorkspaceKnowledge() ?? emptyKnowledge);
        setLoadFailed(false);
      } catch {
        setLoadFailed(true);
      }
    }

    function onStorage(event: StorageEvent) {
      if (event.key === workspaceKnowledgeKey || event.key === null) load();
    }

    load();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [project, unavailable]);

  useEffect(() => {
    if (removing) confirmCancel.current?.focus();
  }, [removing]);

  function restoreFocus(fallback = false) {
    requestAnimationFrame(() => {
      const button = originButton.current;
      (fallback || !button?.isConnected ? notesTitle.current : button)?.focus({ preventScroll: true });
    });
  }

  function update(change: (current: ProjectKnowledge | undefined) => ProjectKnowledge | undefined, message: string) {
    if (disabled) return false;
    try {
      const latest = project && loadProjects().projects.find(({ id }) => id === project.id);
      if (project && !latest) {
        setFeedback("This project is unavailable in this browser.");
        return false;
      }
      const next = change(latest ? latest.knowledge : loadWorkspaceKnowledge());
      if (!next) {
        setFeedback("This note is no longer available.");
        return false;
      }
      if (latest) {
        const saved = saveProject({ ...latest, knowledge: next });
        onProjectsChange(saved.projects);
        setFeedback(saved.persisted ? message : "This browser could only keep the change for this tab.");
      } else {
        saveWorkspaceKnowledge(next);
        setWorkspace(next);
        setFeedback(message);
      }
      return true;
    } catch {
      setFeedback("Couldn’t save your knowledge. Check that browser storage is available and try again.");
      return false;
    }
  }

  function updateNote(noteId: string, change: (notes: KnowledgeNote[]) => KnowledgeNote[], message: string) {
    return update((current) => current?.notes.some(({ id }) => id === noteId)
      ? { ...current, notes: change(current.notes) } : undefined, message);
  }

  function addNote(entry: { title?: string; text: string }) {
    const note = { ...entry, id: crypto.randomUUID() };
    const saved = update((current) => ({
      enabled: current?.enabled ?? true,
      notes: [...(current?.notes ?? []), note],
    }), "Knowledge added.");
    if (saved && !inlineAdd) {
      setAdding(false);
      restoreFocus();
    }
    return saved;
  }

  function cancelEdit() {
    setEditing(undefined);
    restoreFocus();
  }

  function cancelDeletion() {
    setRemoving(undefined);
    restoreFocus();
  }

  return <>
    {(inlineAdd || adding) && <section className="appearance-card knowledge-add-card" aria-labelledby={`${id}-add`}>
      <h2 id={`${id}-add`}>Add knowledge</h2>
      <p>Describe what the builder should follow, such as your design guidelines, technology choices, tone of voice, or business rules.</p>
      <KnowledgeForm savedDraft={addDraft} autoFocus={startAdding || adding} disabled={disabled} scope={scope} onSave={addNote} onCancel={inlineAdd ? undefined : () => {
        setAdding(false);
        restoreFocus();
      }} />
    </section>}
    <section className="appearance-card knowledge-notes" aria-labelledby={`${id}-saved`}>
      <div className="knowledge-notes-heading">
        <h2 ref={notesTitle} id={`${id}-saved`} tabIndex={-1}>{inlineAdd ? "Your knowledge" : "Knowledge notes"}</h2>
        {!inlineAdd && <button type="button" className="secondary" disabled={adding} onClick={(event) => {
          originButton.current = event.currentTarget;
          setAdding(true);
        }}><Plus size={16} aria-hidden="true" />Add knowledge</button>}
      </div>
      {knowledge && (!inlineAdd || knowledge.notes.length > 0) && <SettingSwitch label={project ? "Project memory" : "Workspace memory"}
        description="Use enabled notes in new build plans." icon={BrainCircuit} checked={knowledge.enabled}
        onChange={disabled ? undefined : (enabled) => update((current) => ({ ...(current ?? emptyKnowledge), enabled }),
          enabled ? "Knowledge is on." : "Knowledge is off.")} />}
      {loadFailed ? <p role="alert">Couldn’t load workspace knowledge from this browser.</p>
        : unavailable ? <p>Choose a destination to see its notes.</p>
        : !knowledge ? <p role="status">Loading knowledge…</p>
        : knowledge.notes.length === 0 ? <div className="knowledge-empty">
          <BookOpen size={23} aria-hidden="true" />
          <p>No notes yet. Add your first entry above.</p>
        </div>
        : <ul className="knowledge-note-list" aria-label="Saved knowledge notes">
          {knowledge.notes.map((note, index) => {
            const label = note.title || `note ${index + 1}`;
            return <li key={note.id} className="knowledge-note">
              {editing === note.id ? <KnowledgeForm note={note} autoFocus disabled={disabled} onCancel={cancelEdit} onSave={(entry) => {
                const saved = updateNote(note.id, (notes) => notes.map((item) => item.id === note.id ? { ...item, ...entry } : item), "Changes saved.");
                if (saved) cancelEdit();
                return saved;
              }} /> : <>
                {note.title && <h3>{note.title}</h3>}
                <p>{note.text}</p>
              </>}
              <div className="knowledge-note-controls" hidden={editing === note.id}>
                <SettingSwitch label={`Use ${label}`} checked={note.enabled !== false} onChange={disabled ? undefined : (enabled) =>
                  updateNote(note.id, (notes) => notes.map((item) => item.id === note.id ? { ...item, enabled } : item),
                    enabled ? "Note enabled." : "Note disabled.")} />
                <div className="knowledge-note-actions">
                  <button className="icon-button" type="button" disabled={disabled} aria-label={`Edit ${label}`} onClick={(event) => {
                    originButton.current = event.currentTarget;
                    setRemoving(undefined);
                    setEditing(note.id);
                  }}><Pencil size={16} aria-hidden="true" /></button>
                  <button className="icon-button" type="button" disabled={disabled} aria-label={`Delete ${label}`} onClick={(event) => {
                    originButton.current = event.currentTarget;
                    setEditing(undefined);
                    setRemoving(note.id);
                  }}><Trash2 size={16} aria-hidden="true" /></button>
                </div>
              </div>
              {removing === note.id && <div className="knowledge-note-actions knowledge-confirm" role="group" aria-label="Confirm note deletion"
                onKeyDown={(event) => {
                  if (event.key !== "Escape") return;
                  event.preventDefault();
                  event.stopPropagation();
                  cancelDeletion();
                }}>
                <span>Delete this note?</span>
                <button ref={confirmCancel} className="secondary" type="button" onClick={cancelDeletion}>Cancel</button>
                <button className="secondary" type="button" disabled={disabled} onClick={() => {
                  if (updateNote(note.id, (notes) => notes.filter(({ id }) => id !== note.id), "Note deleted.")) {
                    setRemoving(undefined);
                    restoreFocus(true);
                  }
                }}>Delete</button>
              </div>}
            </li>;
          })}
        </ul>}
      <p className="settings-detail-feedback knowledge-feedback" role="status">{feedback}</p>
    </section>
  </>;
}
