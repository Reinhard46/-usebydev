"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { BookOpen, BrainCircuit, Pencil, Plus, Trash2 } from "lucide-react";
import { useAccountSession } from "../../auth/client";
import {
  changeKnowledge, emptyKnowledge, isProjectKnowledge, legacyKnowledgeKey, loadWorkspaceKnowledge,
  noteLimit, sameNote, saveWorkspaceKnowledge, titleLimit, workspaceKeyFor,
} from "../../build/knowledge";
import type { Change, KnowledgeNote, ProjectKnowledge } from "../../build/knowledge";
import { downloadJson } from "../../build/project-data";
import { useProjectStorage } from "../../build/project-scope";
import type { Project } from "../../build/project-data";
import AppSelect from "../../ui/app-select";
import SettingSwitch from "../setting-switch";
import { blank, useAddDraft, useTabDraft, validEdits, type Draft, type Edit, type Edits } from "./knowledge-drafts";
import "../settings-detail.css";
import "./knowledge-settings.css";

type DraftControl = { value: Draft; onChange: (draft: Draft) => void };
type Feedback = { at: string; message: string; retry?: () => void };
type Props = { onProjectsChange: (projects: Project[]) => void };

function AccountUnavailable() {
  const session = useAccountSession();
  return <div className="appearance-card" role="alert">
    <p>We couldn’t confirm your account. Your notes are hidden until we can check it.</p>
    <button type="button" className="secondary" onClick={() => void session.refetch()}>Retry</button>
  </div>;
}

export default function KnowledgeSettings({ projects, initialProjectId, startAdding, onProjectsChange }: Props & {
  projects?: Project[]; initialProjectId?: string; startAdding: boolean;
}) {
  const scopeId = useId();
  const { projectStorageKey, userId } = useProjectStorage();
  const initial = initialProjectId ?? "";
  const [draft, setDraft] = useAddDraft(projectStorageKey, initial, initial);
  const selection = draft.destination;
  const project = projects?.find(({ id }) => id === selection);
  const unavailable = Boolean(selection && !project);

  return <main className="appearance-page settings-detail-page knowledge-page" aria-labelledby="knowledge-title">
    <header className="appearance-heading">
      <h1 id="knowledge-title">Knowledge</h1>
      <p>Enabled notes guide new plans in Build and project chat. Earlier plans keep their original text.</p>
    </header>
    {!projectStorageKey ? <AccountUnavailable /> :
      <KnowledgeEditor key={JSON.stringify([selection, unavailable])} project={project} inlineAdd unavailable={unavailable}
        addDraft={{ value: draft, onChange: next => setDraft({ ...next, destination: selection }) }}
        startAdding={startAdding && selection === initial} onProjectsChange={onProjectsChange}
        scope={<div className="knowledge-scope">
          <label htmlFor={scopeId}>Save to</label>
          <div className="settings-detail-select">
            <AppSelect id={scopeId} label="Save to" value={selection} describedBy={scopeId + "-hint"} withinWorkspace
              onChange={next => {
                setDraft({ ...draft, destination: next });
                requestAnimationFrame(() => document.getElementById(scopeId)?.focus({ preventScroll: true }));
              }}
              options={[
                { value: "", label: "Workspace (all projects)" },
                ...(unavailable ? [{ value: selection, label: projects ? "Project unavailable" : "Loading project…", disabled: true }] : []),
                ...(projects ?? []).map(({ id, name }) => ({
                  value: id, label: projects?.some(other => other.id !== id && other.name === name) ? name + " · " + id.slice(-6) : name,
                })),
              ]} />
          </div>
        </div>}
        hint={<p className="knowledge-hint" id={scopeId + "-hint"}>
          {userId ? "Saved in this browser for your account." : "Guests share notes in this browser."}{" "}
          Project backups exclude workspace notes. The first note turns memory on.
        </p>} />}
  </main>;
}

function Status({ feedback }: { feedback?: Feedback }) {
  return <div className="knowledge-status">
    <span className="settings-detail-feedback knowledge-feedback" role="status">{feedback?.message}</span>
    {feedback?.retry && <button type="button" className="secondary" onClick={feedback.retry}>Retry</button>}
  </div>;
}

function KnowledgeForm({ control, editing, changed, conflict, autoFocus, disabled, scope, hint, feedback, onSave, onCancel }: {
  control: DraftControl; editing?: boolean; changed?: boolean; conflict?: boolean; autoFocus?: boolean;
  disabled: boolean; scope?: ReactNode; hint?: ReactNode; feedback?: Feedback;
  onSave: (entry: Draft, field: HTMLTextAreaElement | null) => void; onCancel?: () => void;
}) {
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const focused = useRef(false);
  const { value: draft, onChange } = control;
  const blocked = disabled || !draft.text.trim() || (editing && !changed && !conflict);

  useLayoutEffect(() => {
    if (autoFocus && !disabled && !focused.current) {
      focused.current = true;
      field.current?.focus({ preventScroll: true });
    }
  }, [autoFocus, disabled]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!blocked) onSave({ title: draft.title.trim(), text: draft.text.trim() }, field.current);
  }

  return <form className="knowledge-note-form" onSubmit={submit} onKeyDown={event => {
    if (event.key === "Escape" && onCancel) {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }
  }}>
    <label className="sr-only" htmlFor={id + "-title"}>Title (optional)</label>
    <input id={id + "-title"} type="text" placeholder="Title (optional) · e.g. Design guidelines"
      maxLength={titleLimit} value={draft.title} disabled={disabled} onChange={e => onChange({ ...draft, title: e.target.value })} />
    <label className="sr-only" htmlFor={id + "-note"}>{editing ? "Edit knowledge note" : "Knowledge note"}</label>
    <textarea ref={field} id={id + "-note"} required rows={4} maxLength={noteLimit} disabled={disabled}
      placeholder="For example, use plain language, put the most important action first, and include a keyboard-friendly way to complete it."
      value={draft.text} onChange={e => onChange({ ...draft, text: e.target.value })} />
    {hint}
    <div className="knowledge-form-footer">
      {scope}
      <div className="knowledge-note-actions">
        {onCancel && <button type="button" className="secondary" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="secondary" disabled={blocked}>
          {conflict ? "Save as new note" : editing ? "Save changes" : "Add to knowledge"}
        </button>
      </div>
    </div>
    <Status feedback={feedback} />
  </form>;
}

export function KnowledgeEditor({ project, inlineAdd, startAdding, unavailable, scope, hint, addDraft, onProjectsChange }: Props & {
  project?: Project; inlineAdd?: boolean; startAdding?: boolean; unavailable?: boolean; scope?: ReactNode; hint?: ReactNode; addDraft?: DraftControl;
}) {
  const { loadProjects, saveProject, projectStorageKey } = useProjectStorage();
  const id = useId();
  const [drawerDraft, setDrawerDraft] = useAddDraft(inlineAdd ? null : projectStorageKey, "drawer/" + project?.id, "");
  const [adding, setAdding] = useState(Boolean(drawerDraft.text || drawerDraft.title));
  const [edits, setEdits, editsRef] = useTabDraft<Edits>(
    projectStorageKey && !unavailable ? JSON.stringify(["knowledge-edits", projectStorageKey, project?.id]) : null,
    { entries: [] }, validEdits);
  const [removing, setRemoving] = useState<KnowledgeNote>();
  const [feedback, setFeedback] = useState<Feedback>();
  const [workspace, setWorkspace] = useState<ProjectKnowledge>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [legacy, setLegacy] = useState(false);
  const mounted = useRef(false);
  const [switches, setSwitches] = useState<Record<string, { enabled: boolean }>>({});
  const [focusEdit, setFocusEdit] = useState<string>();
  const saving = useRef(false);
  const notesTitle = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const confirmCancel = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const editing = edits.entries.find(e => e.before.id === edits.active);
  const damaged = project ? project.knowledge !== undefined && !isProjectKnowledge(project.knowledge) : loadFailed;
  const knowledge = unavailable || damaged ? undefined : project ? project.knowledge ?? emptyKnowledge : workspace;
  const notes = knowledge?.notes ?? [];
  const disabled = !knowledge || !projectStorageKey;
  const workspaceKey = workspaceKeyFor(projectStorageKey);
  const addControl = addDraft ?? { value: drawerDraft, onChange: (next: Draft) => setDrawerDraft({ ...next, destination: "" }) };
  const currentAdd = useRef(addControl.value);
  const target = (note: KnowledgeNote) => "note/" + note.id;
  const status = (at: string) => feedback?.at === at ? feedback : undefined;

  useLayoutEffect(() => { currentAdd.current = addControl.value; });
  function readLibrary() {
    try {
      setWorkspace(loadWorkspaceKnowledge(projectStorageKey) ?? emptyKnowledge);
      setLoadFailed(false);
    } catch {
      setWorkspace(undefined);
      setLoadFailed(true);
    }
  }

  useLayoutEffect(() => {
    mounted.current = true;
    function sync(event: StorageEvent) {
      if (event.key !== null && event.key !== (project ? projectStorageKey : workspaceKey)) return;
      setFeedback(previous => previous?.retry ? previous : undefined);
      if (!project && !unavailable) readLibrary();
    }
    if (projectStorageKey) {
      try { setLegacy(localStorage.getItem(legacyKnowledgeKey) !== null); }
      catch { /* The editor handles inaccessible storage separately. */ }
      if (!project && !unavailable) readLibrary();
    }
    window.addEventListener("storage", sync);
    return () => {
      mounted.current = false;
      window.removeEventListener("storage", sync);
    };
  }, [project?.id, projectStorageKey, workspaceKey, unavailable]);

  useLayoutEffect(() => {
    if (removing) confirmCancel.current?.focus();
  }, [removing]);

  useLayoutEffect(() => {
    if (!removing || !knowledge || notes.some(n => sameNote(n, removing))) return;
    setRemoving(undefined);
    setFeedback({ at: notes.some(n => n.id === removing.id) ? target(removing) : "memory",
      message: "Note changed elsewhere. Deletion canceled." });
    focusRow(removing.id);
  }, [removing, knowledge]);

  function focusRow(noteId?: string) {
    requestAnimationFrame(() => {
      if (!mounted.current) return;
      const row = Array.from(list.current?.children ?? []).find(e => e.getAttribute("data-id") === noteId);
      const el = row?.querySelector<HTMLButtonElement>(".knowledge-note-controls:not([hidden]) button") ?? notesTitle.current;
      el?.focus({ preventScroll: true });
      const rect = el?.getBoundingClientRect();
      if (rect && (rect.top < 0 || rect.bottom > innerHeight)) el?.scrollIntoView({ block: "nearest" });
    });
  }

  function update(at: string, change: Change, message: string, done?: () => void) {
    if (disabled || !projectStorageKey) return;
    // Show each switch intent immediately. Web Locks still apply every write in order.
    const enabled = change.type === "memory" ? change.enabled : change.type === "edit" ? change.patch.enabled : undefined;
    const intent = enabled === undefined ? undefined : { enabled };
    if (intent) setSwitches(prev => ({ ...prev, [at]: intent }));
    else if (saving.current) return;
    else saving.current = true;
    function finishWrite() {
      if (!intent) saving.current = false;
      else if (mounted.current) setSwitches(prev => {
        if (prev[at] !== intent) return prev;
        const next = { ...prev };
        delete next[at];
        return next;
      });
    }
    function commit() {
      if (!mounted.current) return;
      const latest = project && loadProjects().projects.find(p => p.id === project.id);
      if (project && !latest) {
        setFeedback({ at, message: "Project unavailable. Your draft is kept in this tab." });
        return;
      }
      const current = latest ? latest.knowledge : loadWorkspaceKnowledge(projectStorageKey);
      const next = changeKnowledge(current, change);
      if (next && latest) {
        const result = saveProject({ ...latest, knowledge: next }, { knowledgeOnly: true });
        onProjectsChange(result.projects);
      } else if (next) {
        saveWorkspaceKnowledge(projectStorageKey, next);
        setWorkspace(next);
      } else {
        if (latest) onProjectsChange(loadProjects().projects);
        else setWorkspace(current ?? emptyKnowledge);
        setFeedback({ at, message: "Changed elsewhere. Review the latest version." });
        return;
      }
      setFeedback({ at, message });
      done?.();
    }

    function failed() {
      if (mounted.current) setFeedback({ at, message: "Couldn’t save. Check browser storage.",
        retry: () => update(at, change, message, done) });
    }
    // Serialize the read, version check and write across tabs where Web Locks are available.
    if (navigator.locks) {
      void navigator.locks.request("knowledge/" + projectStorageKey, commit)
        .catch(failed).finally(finishWrite);
    } else {
      try { commit(); } catch { failed(); } finally { finishWrite(); }
    }
  }

  function addNote(draft: Draft, field: HTMLTextAreaElement | null) {
    const original = addControl.value;
    const note = { text: draft.text, title: draft.title || undefined, id: crypto.randomUUID() };
    update(inlineAdd ? "add" : "memory", { type: "add", note }, "Knowledge added.", () => {
      if (currentAdd.current !== original) return;
      addControl.onChange(blank);
      if (inlineAdd) field?.focus({ preventScroll: true });
      else {
        setAdding(false);
        requestAnimationFrame(() => addButton.current?.focus({ preventScroll: true }));
      }
    });
  }

  function edit(entry: Edit) {
    setFeedback(undefined);
    setRemoving(undefined);
    setFocusEdit(entry.before.id);
    setEdits({ active: entry.before.id, entries: [...edits.entries.filter(e => e.before.id !== entry.before.id), entry] });
  }

  function finish(entry: Edit) {
    const current = editsRef.current;
    if (!current.entries.includes(entry)) return;
    const active = current.active === entry.before.id;
    setEdits({ active: active ? undefined : current.active, entries: current.entries.filter(e => e !== entry) });
    if (active) focusRow(entry.before.id);
  }

  function cancelDeletion() {
    setRemoving(undefined);
    setFeedback(undefined);
    requestAnimationFrame(() => {
      const row = Array.from(list.current?.children ?? []).find(e => e.getAttribute("data-id") === removing?.id);
      row?.querySelector<HTMLButtonElement>(".knowledge-note-controls button:last-child")?.focus({ preventScroll: true });
    });
  }

  function editForm(entry: Edit, latest?: KnowledgeNote) {
    const { before, draft } = entry;
    const conflict = !latest || !sameNote(before, latest);
    const at = target(before);
    return <>
      {conflict && <div role="alert" className="knowledge-conflict">
        <strong>{latest ? "This note changed in another tab." : "This note was deleted in another tab."}</strong>
        {latest && <p>{latest.title && <b>{latest.title} · </b>}{latest.text}</p>}
        <p>Keep your draft as a new note or cancel to discard your draft.</p>
      </div>}
      <KnowledgeForm editing autoFocus={focusEdit === entry.before.id} disabled={disabled} conflict={conflict} feedback={status(at)}
        control={{ value: draft, onChange: value => edit({ before, draft: value }) }}
        changed={draft.text.trim() !== before.text || draft.title.trim() !== (before.title ?? "")}
        onCancel={() => { setFeedback(undefined); finish(entry); }}
        onSave={value => {
          const patch = { title: value.title || undefined, text: value.text };
          if (conflict) update(at, { type: "add", note: { ...patch, id: crypto.randomUUID() } }, "New note saved.", () => finish(entry));
          else update(at, { type: "edit", before, patch }, "Changes saved.", () => finish(entry));
        }} />
    </>;
  }

  if (!projectStorageKey) return <AccountUnavailable />;
  const missingDrafts = knowledge ? edits.entries.filter(entry => !notes.some(n => n.id === entry.before.id)) : [];
  return <>
    {(inlineAdd || adding) && <section className="appearance-card knowledge-add-card" aria-labelledby={id + "-add"}>
      <h2 id={id + "-add"}>Add knowledge</h2>
      <p>Describe what the builder should follow, such as your design guidelines, technology choices, tone of voice, or business rules.</p>
      <KnowledgeForm autoFocus={startAdding || adding} disabled={disabled} scope={scope} hint={hint}
        control={{ value: addControl.value, onChange: draft => { setFeedback(undefined); addControl.onChange(draft); } }}
        feedback={status("add")} onSave={addNote} onCancel={inlineAdd ? undefined : () => {
          addControl.onChange(blank);
          setAdding(false);
          setFeedback(undefined);
          requestAnimationFrame(() => addButton.current?.focus({ preventScroll: true }));
        }} />
    </section>}
    <section className="appearance-card knowledge-notes" aria-labelledby={id + "-saved"}>
      <div className="knowledge-notes-heading">
        <h2 ref={notesTitle} id={id + "-saved"} tabIndex={-1}>{inlineAdd ? "Your knowledge" : "Knowledge notes"}</h2>
        {!inlineAdd && <button ref={addButton} type="button" className="secondary" disabled={adding || disabled}
          onClick={() => setAdding(true)}><Plus size={16} aria-hidden="true" />Add knowledge</button>}
        {inlineAdd && <button type="button" className="secondary" disabled={!notes.length}
          onClick={() => downloadJson(knowledge, project ? "project-knowledge.json" : "workspace-knowledge.json")}>Export notes</button>}
      </div>
      {!unavailable && legacy && <p className="knowledge-hint">Older notes on this browser have no recorded owner. They remain stored separately and are excluded from new plans.</p>}
      {knowledge && (!inlineAdd || notes.length > 0) && <SettingSwitch label={project ? "Project memory" : "Workspace memory"}
        description="Use enabled notes in new build plans." icon={BrainCircuit} checked={switches.memory?.enabled ?? knowledge.enabled}
        onChange={enabled => update("memory", { type: "memory", before: !enabled, enabled },
          enabled ? "Knowledge is on." : "Knowledge is off.")} />}
      <Status feedback={status("memory")} />
      {damaged ? <div role="alert" className="knowledge-recovery">
        <p>Couldn’t load these notes. The original data is unchanged.</p>
        <button type="button" className="secondary" onClick={() => project ? onProjectsChange(loadProjects().projects) : readLibrary()}>Retry</button>
        <button type="button" className="secondary" onClick={() => {
          try {
            const data = project ? project.knowledge : workspaceKey && localStorage.getItem(workspaceKey);
            if (data == null) throw new Error();
            downloadJson({ original: data }, "knowledge-recovery.json");
          } catch { setFeedback({ at: "memory", message: "Couldn’t read the original notes." }); }
        }}>Download recovery copy</button>
      </div> : unavailable ? <p>Choose a destination to see its notes.</p>
        : knowledge && !notes.length && !missingDrafts.length && <div className="knowledge-empty">
          <BookOpen size={23} aria-hidden="true" />
          <p>No notes yet. Add your first entry above.</p>
        </div>}
      {(notes.length > 0 || missingDrafts.length > 0) && <ul ref={list} className="knowledge-note-list" aria-label="Saved knowledge notes">
        {notes.map((note, index) => {
          const label = note.title || "note " + (index + 1);
          const at = target(note);
          const active = editing?.before.id === note.id;
          const confirming = removing && sameNote(removing, note);
          const existing = edits.entries.find(entry => entry.before.id === note.id);
          return <li key={note.id} data-id={note.id} className="knowledge-note">
            {active ? editForm(editing, note) : <>
              {note.title && <h3>{note.title}</h3>}
              <p>{note.text}</p>
            </>}
            <div className="knowledge-note-controls" hidden={active}>
              <SettingSwitch label={"Use " + label} checked={switches[at]?.enabled ?? note.enabled !== false}
                onChange={enabled => update(at, { type: "edit", before: { ...note, enabled: !enabled }, patch: { enabled } },
                  enabled ? "Note enabled." : "Note disabled.")} />
              <div className="knowledge-note-actions">
                {existing && <small>Draft kept</small>}
                <button className="icon-button" type="button" aria-label={"Edit " + label} onClick={() =>
                  edit(existing ?? { before: note, draft: { title: note.title ?? "", text: note.text } })}>
                  <Pencil size={16} aria-hidden="true" /></button>
                <button className="icon-button" type="button" aria-label={"Delete " + label} onClick={() => {
                  setFeedback(undefined);
                  setRemoving(note);
                }}><Trash2 size={16} aria-hidden="true" /></button>
              </div>
            </div>
            {confirming && <div className="knowledge-note-actions knowledge-confirm" role="group" aria-label="Confirm note deletion"
              onKeyDown={event => {
                if (event.key !== "Escape") return;
                event.preventDefault();
                event.stopPropagation();
                cancelDeletion();
              }}>
              <span>Delete this note?</span>
              <button ref={confirmCancel} className="secondary" type="button" onClick={cancelDeletion}>Cancel</button>
              <button className="secondary" type="button" onClick={() => {
                const neighbor = notes[index + 1] ?? notes[index - 1];
                update(at, { type: "delete", before: removing }, "Note deleted.", () => {
                  setRemoving(undefined);
                  setFeedback({ at: neighbor ? target(neighbor) : "memory", message: "Note deleted." });
                  focusRow(neighbor?.id);
                });
              }}>Delete</button>
            </div>}
            {!active && <Status feedback={status(at)} />}
          </li>;
        })}
        {missingDrafts.map(entry => <li className="knowledge-note" key={entry.before.id} data-id={entry.before.id}>
          {editForm(entry)}
        </li>)}
      </ul>}
    </section>
  </>;
}
