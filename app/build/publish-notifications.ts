export const publishNotificationsKey = "usebydev.publish-notifications.v1";
const notificationLimit = 10;

export function loadPublishNotifications(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(publishNotificationsKey) ?? "[]");
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function setPublishNotification(projectId: string, failed: boolean) {
  const remaining = loadPublishNotifications().filter((id) => id !== projectId);
  const next = failed ? [projectId, ...remaining].slice(0, notificationLimit) : remaining;
  try {
    if (next.length) localStorage.setItem(publishNotificationsKey, JSON.stringify(next));
    else localStorage.removeItem(publishNotificationsKey);
    return next;
  } catch {
    return loadPublishNotifications();
  }
}
