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

type Skill = { id: string; name: string; instructions: string };
export type ProjectSkills = { disabled: string[]; custom: Skill[] };
export const emptySkills: ProjectSkills = { disabled: [], custom: [] };

export function listProjectSkills(skills = emptySkills) {
  const disabled = new Set(skills.disabled);
  return [...defaultSkills, ...skills.custom].map((skill) => ({ ...skill, enabled: !disabled.has(skill.id) }));
}

export function activeSkillInstructions(skills?: ProjectSkills) {
  return listProjectSkills(skills).filter(({ enabled }) => enabled).map(({ name, instructions }) => `${name} — ${instructions}`);
}

export function setSkillEnabled(skills: ProjectSkills | undefined, id: string, enabled: boolean): ProjectSkills {
  const { disabled, custom } = skills ?? emptySkills;
  return { custom, disabled: enabled ? disabled.filter((entry) => entry !== id) : [...new Set([...disabled, id])] };
}
