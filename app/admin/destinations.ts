import { providers } from "../connections/types";

export const overviewPath = "/admin";
export const projectsPath = "/admin/projects";
export const keysPath = "/admin/api-keys";

// Only exact, local destinations can survive sign-in and two-factor verification.
export function isAdminDestination(path: string) {
  return path === overviewPath || path === projectsPath || path === keysPath ||
    providers.some(id => path === keysPath + "?provider=" + id);
}
