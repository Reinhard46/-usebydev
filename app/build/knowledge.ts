export type KnowledgeNote = { id: string; title?: string; text: string; enabled?: boolean };
export type ProjectKnowledge = { enabled: boolean; notes: KnowledgeNote[] };
export const emptyKnowledge: ProjectKnowledge = { enabled: false, notes: [] };
export const workspaceKnowledgeKey = "usebydev.workspace-knowledge.v1";

function isNote(value: unknown): value is KnowledgeNote {
  if (typeof value !== "object" || value === null) return false;
  const { id, text, title, enabled } = value as Partial<KnowledgeNote>;
  return typeof id === "string" && typeof text === "string"
    && (title === undefined || typeof title === "string")
    && (enabled === undefined || typeof enabled === "boolean");
}

export function isProjectKnowledge(value: unknown): value is ProjectKnowledge {
  if (typeof value !== "object" || value === null) return false;
  const { enabled, notes } = value as Partial<ProjectKnowledge>;
  return typeof enabled === "boolean" && Array.isArray(notes) && notes.every(isNote);
}

export function loadWorkspaceKnowledge(): ProjectKnowledge | undefined {
  const saved = localStorage.getItem(workspaceKnowledgeKey);
  if (saved === null) return;
  const knowledge: unknown = JSON.parse(saved);
  if (!isProjectKnowledge(knowledge)) throw new Error("Invalid workspace knowledge");
  return knowledge;
}

export function saveWorkspaceKnowledge(knowledge: ProjectKnowledge) {
  localStorage.setItem(workspaceKnowledgeKey, JSON.stringify(knowledge));
}

export function activeKnowledgeNotes(projectKnowledge?: ProjectKnowledge) {
  let workspaceKnowledge: ProjectKnowledge | undefined;
  try {
    workspaceKnowledge = loadWorkspaceKnowledge();
  } catch {
    // Planning can still use project notes when browser storage is unavailable.
  }
  return [workspaceKnowledge, projectKnowledge].flatMap((knowledge) =>
    knowledge?.enabled ? knowledge.notes.filter((note) => note.enabled !== false).map(({ text }) => text) : []);
}
