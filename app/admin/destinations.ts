import { providers } from "../connections/types";

export const overviewPath = "/admin";
export const deploymentsPath = "/admin/deployments";
export const projectsPath = "/admin/projects";
export const keysPath = "/admin/api-keys";

// Only exact, local destinations can survive sign-in and two-factor verification.
export const sectionLabels = {
  "users-teams": "Users & teams",
  support: "Support",
  database: "Database",
  backups: "Backups",
  "system-health": "System health",
  "billing-usage": "Billing & usage",
  "plans-credits": "Plans & credits",
  "roles-access": "Roles & access",
  sessions: "Sessions",
  "audit-log": "Audit log",
} as const;

export function isAdminSection(section: string): section is keyof typeof sectionLabels {
  return Object.hasOwn(sectionLabels,section);
}

export function isAdminDestination(path: string) {
  return (path.startsWith("/admin/") && isAdminSection(path.slice("/admin/".length))) ||
    path === overviewPath || path === projectsPath || path === deploymentsPath || path === keysPath || path === keysPath + "/github" ||
    providers.some(id => path === keysPath + "?provider=" + id);
}
