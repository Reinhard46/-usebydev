import { useId, useRef, useState } from "react";
import { instructionsLimit, isSkill, nameLimit, type Skill } from "../../build/project-skills";

export type Draft = { before?: Skill; name: string; instructions: string };
export type Drafts = { active?: string; entries: Draft[] };
export const draftId = (draft: Draft) => draft.before?.id ?? "";

export function validDrafts(value: Drafts) {
  return Array.isArray(value?.entries) && value.entries.every(draft =>
    typeof draft?.name === "string" && draft.name.length <= nameLimit &&
    typeof draft.instructions === "string" && draft.instructions.length <= instructionsLimit &&
    (draft.before === undefined || isSkill(draft.before)));
}

export default function SkillForm({ draft, conflict, latest, pending, error, retry, onChange, onSave, onCancel }: {
  draft: Draft;
  conflict: boolean;
  latest?: Skill;
  pending: boolean;
  error?: string;
  retry?: boolean;
  onChange: (next: Draft) => void;
  onSave: (fields: Draft) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const name = useRef<HTMLInputElement>(null);
  const instructions = useRef<HTMLTextAreaElement>(null);
  const [submitted, setSubmitted] = useState(false);
  const missingName = submitted && !draft.name.trim();
  const missingInstructions = submitted && !draft.instructions.trim();
  const unchanged = !conflict && draft.before && draft.before.name === draft.name.trim()
    && draft.before.instructions === draft.instructions.trim();
  const duplicate = error === "A skill with that name already exists.";
  const message = missingName && missingInstructions ? "Enter a name and instructions."
    : missingName ? "Enter a skill name." : missingInstructions ? "Enter instructions." : error;

  function update(next: Draft) {
    onChange(next);
  }

  return <form className="skill-form" noValidate aria-busy={pending} onSubmit={event => {
    event.preventDefault();
    if (unchanged || pending) return;
    const fields = { ...draft, name: draft.name.trim(), instructions: draft.instructions.trim() };
    const missing = !fields.name ? "name" : !fields.instructions ? "instructions" : undefined;
    setSubmitted(true);
    if (missing) (missing === "name" ? name : instructions).current?.focus({ preventScroll: true });
    else onSave(fields);
  }}>
    {conflict && <div className="skill-conflict" role="alert">
      <p>{latest ? "This skill changed elsewhere." : "This skill was deleted elsewhere."} Your draft is below. Save a separate skill or cancel to discard your draft.</p>
      {latest && <p>Latest version · <strong>{latest.name}</strong> — {latest.instructions}</p>}
    </div>}
    <label htmlFor={id + "-name"}>Skill name</label>
    <input ref={name} id={id + "-name"} name="name" maxLength={nameLimit} required readOnly={pending}
      value={draft.name} onChange={e => update({ ...draft, name: e.target.value })}
      aria-invalid={missingName || duplicate} aria-describedby={id + "-feedback"} />
    <label htmlFor={id + "-instructions"}>Instructions</label>
    <textarea ref={instructions} id={id + "-instructions"} name="instructions" maxLength={instructionsLimit} rows={4}
      value={draft.instructions} required readOnly={pending} onChange={e => update({ ...draft, instructions: e.target.value })}
      aria-invalid={missingInstructions} aria-describedby={id + "-feedback"} />
    <p id={id + "-feedback"} className="settings-detail-feedback skill-save-feedback" role="alert">{pending ? "Saving…" : message}</p>
    <div className="skill-form-actions">
      <button type="button" className="secondary" disabled={pending} onClick={onCancel}>Cancel</button>
      <button type="submit" className="secondary" disabled={unchanged} aria-disabled={pending || !!unchanged}>
        {retry ? "Retry" : conflict ? "Save as new skill" : draft.before ? "Save changes" : "Save skill"}
      </button>
    </div>
  </form>;
}
