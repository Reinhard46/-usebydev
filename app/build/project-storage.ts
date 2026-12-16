export const legacyProjectKey = "usebydev.projects.v1";

export function projectKeyFor(userId: string | null) {
  if (userId === null) return "usebydev.projects.v2.guest";
  if (!userId.trim()) throw new Error("Check your account before opening projects.");
  return "usebydev.projects.v2.account." + encodeURIComponent(userId);
}

// Turn a browser-wide legacy list into an explicit selection. Never change the original.
export function selectProjects<T extends { id: string }>(items: T[], ids: Set<string>) {
  return items.filter(item => ids.has(item.id));
}

export function newProjects<T extends { id: string }>(current: T[], incoming: T[]) {
  const known = new Set(current.map(item => item.id));
  return incoming.filter(item => {
    if (known.has(item.id)) return false;
    known.add(item.id);
    return true;
  });
}
