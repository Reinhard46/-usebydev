import { workspaceNoticeChange } from "./workspace-notices";

export const publishNotificationsKey = (scope: string) => "usebydev.publish-notifications.v2." + scope;

export function loadPublishNotifications(scope: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(publishNotificationsKey(scope)) ?? "[]");
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string").slice(0, 10) : [];
  } catch {
    return [];
  }
}

export function setPublishNotification(scope: string | undefined, projectId: string, failed: boolean) {
  if (!scope) return false;
  const remaining = loadPublishNotifications(scope).filter((id) => id !== projectId);
  const next = failed ? [projectId, ...remaining].slice(0, 10) : remaining;
  try {
    if (next.length) localStorage.setItem(publishNotificationsKey(scope), JSON.stringify(next));
    else localStorage.removeItem(publishNotificationsKey(scope));
    window.dispatchEvent(new Event(workspaceNoticeChange));
    return true;
  } catch {
    return false;
  }
}
