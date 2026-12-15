import type { WorkspaceNotice } from "./notification-preferences";

const topics = new Set(["security", "account", "connectors", "projects", "billing", "team"]);

export function validNotices(value: unknown): WorkspaceNotice[] {
  if (!Array.isArray(value)) return [];
  return value.filter((row): row is WorkspaceNotice => {
    if (!row || typeof row !== "object" || !topics.has(row.topic)) return false;
    if (typeof row.id !== "string" || !row.id || typeof row.title !== "string" || !row.title.trim()) return false;
    if ([row.detail, row.projectId, row.ticketId].some((field) => field !== undefined && typeof field !== "string")) return false;
    if (row.createdAt !== undefined && (typeof row.createdAt !== "string" || !Number.isFinite(Date.parse(row.createdAt)))) return false;
    return true;
  });
}

// Old unscoped records have no reliable owner. Never assign them to the next visitor.
export function historyKey(scope: string) {
  return "activity.v2." + scope;
}

export function latestNotices(local: WorkspaceNotice[], account: WorkspaceNotice[]) {
  const time = (notice: WorkspaceNotice) => notice.createdAt ? Date.parse(notice.createdAt) : 0;
  return [...local, ...account].sort((a, b) => time(b) - time(a));
}
