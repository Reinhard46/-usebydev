export type KnowledgeNote = { id: string; title?: string; text: string; enabled?: boolean };
export type ProjectKnowledge = { enabled: boolean; notes: KnowledgeNote[] };
export const emptyKnowledge: ProjectKnowledge = { enabled: false, notes: [] };
export const titleLimit = 120;
export const noteLimit = 600;

// The v1 library has no owner. Never read it into any account, guest session or plan.
export const legacyKnowledgeKey = "usebydev.workspace-knowledge.v1";
export function workspaceKeyFor(scope: string | null) {
  return scope ? "usebydev.workspace-knowledge.v2." + scope : null;
}

function isNote(value: unknown): value is KnowledgeNote {
  if (typeof value !== "object" || value === null) return false;
  const { id, text, title, enabled } = value as Partial<KnowledgeNote>;
  return typeof id === "string" && id.trim().length > 0
    && typeof text === "string" && text.trim().length > 0 && text.length <= noteLimit
    && (title === undefined || (typeof title === "string" && title.length <= titleLimit))
    && (enabled === undefined || typeof enabled === "boolean");
}

export function isProjectKnowledge(value: unknown): value is ProjectKnowledge {
  if (typeof value !== "object" || value === null) return false;
  const { enabled, notes } = value as Partial<ProjectKnowledge>;
  return typeof enabled === "boolean" && Array.isArray(notes) && notes.every(isNote)
    && new Set(notes.map(note => note.id)).size === notes.length;
}

export function loadWorkspaceKnowledge(scope: string | null): ProjectKnowledge | undefined {
  const key = workspaceKeyFor(scope);
  if (!key) throw new Error("Account unavailable");
  const saved = localStorage.getItem(key);
  if (saved === null) return;
  const knowledge: unknown = JSON.parse(saved);
  if (!isProjectKnowledge(knowledge)) throw new Error("Invalid workspace knowledge");
  return knowledge;
}

export function saveWorkspaceKnowledge(scope: string | null, knowledge: ProjectKnowledge) {
  const key = workspaceKeyFor(scope);
  if (!key || !isProjectKnowledge(knowledge)) throw new Error("Cannot save knowledge");
  localStorage.setItem(key, JSON.stringify(knowledge));
}

export function activeKnowledgeNotes(scope: string | null, projectKnowledge?: ProjectKnowledge) {
  if (!scope) return [];
  let workspaceKnowledge: ProjectKnowledge | undefined;
  try {
    workspaceKnowledge = loadWorkspaceKnowledge(scope);
  } catch {
    // A damaged library must not block plans in other destinations.
  }
  return [workspaceKnowledge, projectKnowledge].flatMap((knowledge) =>
    isProjectKnowledge(knowledge) && knowledge.enabled
      ? knowledge.notes.filter((note) => note.enabled !== false).map(({ text }) => text) : []);
}

export type Change =
  | { type: "add"; note: KnowledgeNote }
  | { type: "memory"; before: boolean; enabled: boolean }
  | { type: "edit"; before: KnowledgeNote; patch: Partial<Omit<KnowledgeNote, "id">> }
  | { type: "delete"; before: KnowledgeNote };

export function sameNote(a: KnowledgeNote, b: KnowledgeNote) {
  return a.id === b.id && a.text === b.text && a.title === b.title && (a.enabled !== false) === (b.enabled !== false);
}

// Compare with the snapshot taken when editing or confirming began, even after a storage event.
export function changeKnowledge(current: ProjectKnowledge | undefined, change: Change): ProjectKnowledge | undefined {
  if (current !== undefined && !isProjectKnowledge(current)) throw new Error("Invalid knowledge");
  const notes = current?.notes ?? [];
  if (change.type === "add") {
    if (!isNote(change.note) || notes.some(n => n.id === change.note.id)) return;
    return { enabled: current?.enabled ?? true, notes: [...notes, change.note] };
  }
  if (change.type === "memory") {
    if ((current?.enabled ?? false) !== change.before) return;
    return { enabled: change.enabled, notes };
  }
  const index = notes.findIndex(n => sameNote(n, change.before));
  if (!current || index < 0) return;
  const updated = notes.slice();
  if (change.type === "delete") updated.splice(index, 1);
  else updated[index] = { ...updated[index], ...change.patch, id: change.before.id };
  return { enabled: current.enabled, notes: updated };
}
