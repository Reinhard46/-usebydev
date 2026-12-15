// Ownership applies only to the Audit log. Project backups never carry the
// association, and reading an old project must never claim it for a new user.
const prefix = "usebydev.project-audit.";
export const projectAuditChanged = "usebydev:project-audit";

async function fingerprint(userId: string, projectId: string) {
  const bytes = new TextEncoder().encode(JSON.stringify([prefix, userId, projectId]));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function rememberNewProject(projectId: string) {
  try {
    // Start the session check in the creating tab before navigation.
    const response = await fetch("/api/auth/get-session", { cache: "no-store" });
    if (!response.ok) return;
    const userId = (await response.json())?.user?.id;
    if (!userId || typeof userId !== "string") return;
    const key = prefix + projectId;
    const owner = await fingerprint(userId, projectId);
    if (localStorage.getItem(key) !== null) return;
    localStorage.setItem(key, owner);
    window.dispatchEvent(new Event(projectAuditChanged));
  } catch {
    // Offline, guest and unverified saves stay out of all account logs.
  }
}

export function projectAuditStorageChanged(key: string | null) {
  return key === null || key.startsWith(prefix);
}

export async function ownedProjectIds(userId: string, ids: string[]) {
  const owned = new Set<string>();
  await Promise.all(ids.map(async id => {
    const value = localStorage.getItem(prefix + id);
    if (value && value === await fingerprint(userId, id)) owned.add(id);
  }));
  return owned;
}
