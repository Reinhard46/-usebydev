const defaultSkills = [
  { id: "accessibility", name: "Accessibility", instructions: "Provide semantic controls, keyboard support, visible focus, and descriptive labels." },
  { id: "data-and-apis", name: "Data and APIs", instructions: "Define the data model, validate inputs, and handle API failures and retries." },
  { id: "native-mobile-quality", name: "Native mobile quality", instructions: "For native apps, follow platform conventions for navigation, touch targets, and safe areas." },
  { id: "performance-discipline", name: "Performance discipline", instructions: "Keep assets and requests lightweight and check performance on the target devices." },
  { id: "platform-targeting", name: "Platform targeting", instructions: "Plan the interface and testing for the project's selected platforms." },
  { id: "product-copy", name: "Product copy", instructions: "Use clear labels, concise instructions, and actionable status messages." },
  { id: "production-ui-quality", name: "Production UI quality", instructions: "Use a consistent visual hierarchy and test layouts at the supported screen sizes." },
  { id: "reliable-product-states", name: "Reliable product states", instructions: "Design loading, empty, success, and error states for every main flow." },
  { id: "security-by-default", name: "Security by default", instructions: "Validate permissions on the server and keep private credentials in server-side configuration." },
  { id: "website-vs-native", name: "Website vs Native", instructions: "Use web patterns for websites and native controls for native apps." },
];

export type Skill = { id: string; name: string; instructions: string };
export type ProjectSkills = { disabled: string[]; custom: Skill[] };
export const emptySkills: ProjectSkills = { disabled: [], custom: [] };
export const nameLimit = 60;
export const instructionsLimit = 600;

export type SkillChange =
  | { type: "add"; skill: Skill }
  | { type: "edit"; before: Skill; skill: Skill }
  | { type: "delete"; before: Skill }
  | { type: "toggle"; id: string; enabled: boolean };

const nameKey = (name: string) => name.trim().normalize("NFC").toLowerCase();

export function isSkill(value: unknown): value is Skill {
  if (!value || typeof value !== "object") return false;
  const { id, name, instructions } = value as Partial<Skill>;
  return typeof id === "string" && !!id.trim() && id === id.trim()
    && typeof name === "string" && !!name.trim() && name.length <= nameLimit
    && typeof instructions === "string" && !!instructions.trim() && instructions.length <= instructionsLimit;
}

export function isProjectSkills(value: unknown): value is ProjectSkills {
  if (!value || typeof value !== "object") return false;
  const { disabled, custom } = value as Partial<ProjectSkills>;
  if (!Array.isArray(disabled) || !Array.isArray(custom)) return false;
  const ids = new Set(defaultSkills.map(skill => skill.id));
  const names = new Set(defaultSkills.map(skill => nameKey(skill.name)));
  for (const skill of custom) {
    if (!isSkill(skill) || ids.has(skill.id) || names.has(nameKey(skill.name))) return false;
    ids.add(skill.id);
    names.add(nameKey(skill.name));
  }
  return disabled.every(id => ids.has(id)) && new Set(disabled).size === disabled.length;
}

export function listProjectSkills(skills = emptySkills) {
  if (!isProjectSkills(skills)) return [];
  const disabled = new Set(skills.disabled);
  return [...defaultSkills, ...skills.custom].map((skill) => ({ ...skill, enabled: !disabled.has(skill.id) }));
}

export function activeSkillInstructions(skills?: ProjectSkills) {
  return listProjectSkills(skills).filter(({ enabled }) => enabled).map(({ name, instructions }) => name + " — " + instructions);
}

export function sameSkill(a: Skill, b: Skill) {
  return a.id === b.id && a.name === b.name && a.instructions === b.instructions;
}

// Resolve changes against the most recent persisted project, never an entire stale editor snapshot.
export function changeSkills(current: ProjectSkills = emptySkills, change: SkillChange): ProjectSkills | string {
  if (!isProjectSkills(current)) return "These skills need recovery.";
  const { disabled, custom } = current;
  if (change.type === "toggle") {
    const { id, enabled } = change;
    if (![...defaultSkills, ...custom].some(skill => skill.id === id)) return "This skill is no longer available.";
    return { custom, disabled: enabled ? disabled.filter(entry => entry !== id) : [...new Set([...disabled, id])] };
  }
  if (change.type !== "add" && !custom.some(skill => sameSkill(skill, change.before))) {
    return "This skill changed elsewhere. Review it before continuing.";
  }
  if (change.type === "delete") {
    return {
      custom: custom.filter(skill => skill.id !== change.before.id),
      disabled: disabled.filter(id => id !== change.before.id),
    };
  }
  const { skill } = change;
  if (!isSkill(skill)) return "Enter a valid name and instructions.";
  const all = [...defaultSkills, ...custom];
  if (change.type === "add" ? all.some(s => s.id === skill.id) : change.before.id !== skill.id) {
    return "This skill ID is already in use.";
  }
  if (all.some(s => s.id !== skill.id && nameKey(s.name) === nameKey(skill.name))) {
    return "A skill with that name already exists.";
  }
  return { disabled, custom: change.type === "add" ? [...custom, skill] : custom.map(s => s.id === skill.id ? skill : s) };
}
