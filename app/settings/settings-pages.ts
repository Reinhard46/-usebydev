export const settingsPageLabels = {
  profile: "Profile",
  team: "Team members",
  security: "Account & Security",
  sessions: "Sessions & sign-ins",
  audit: "Audit log",
  appearance: "Appearance",
  notifications: "Notifications",
  support: "Support",
  privacy: "Privacy & Data",
  legal: "Legal & Terms",
  chat: "Chat & behaviour",
  knowledge: "Knowledge",
  skills: "Skills",
  stacks: "Stacks & Templates",
  connectors: "Connectors",
  deployment: "Deployment",
  "source-control": "Source Control",
  region: "Language & Region",
  billing: "Billing & Usage",
  plans: "Plans & Credits",
  about: "About",
};

export type SettingsPage = keyof typeof settingsPageLabels;

export function isSettingsPage(value: unknown): value is SettingsPage {
  return typeof value === "string" && Object.hasOwn(settingsPageLabels, value);
}

export function settingsPageTitle(page: SettingsPage) {
  return `${page === "deployment" ? "Deployment settings" : settingsPageLabels[page]} · usebydev.com`;
}
