type UsageProject = {
  id: string;
  name: string;
  publishedSite?: unknown;
  checkpoints?: unknown;
};

function countCheckpoints(entries: unknown) {
  if (entries === undefined) return { count: 0, incomplete: false };
  if (!Array.isArray(entries)) return { count: 0, incomplete: true };
  const ids = new Set<string>();
  for (const entry of entries) {
    if (typeof entry?.id === "string" && entry.id.trim()) ids.add(entry.id);
  }
  return { count: ids.size, incomplete: ids.size !== entries.length };
}

// Only count identifiable projects. Never repair or discard browser records here.
export function billingUsage(projects: UsageProject[]) {
  const seen = new Set<string>();
  const items = [];
  let incomplete = false;
  let bytes = 0;
  let checkpoints = 0;
  let previews = 0;
  for (const project of projects) {
    const { id, publishedSite } = project;
    if (!/^[a-z0-9_-]{1,128}$/i.test(id) || seen.has(id)) {
      incomplete = true;
      continue;
    }
    seen.add(id);
    const preview = typeof publishedSite === "string" && /^[a-f0-9]{32}$/.test(publishedSite);
    const result = countCheckpoints(project.checkpoints);
    if (result.incomplete || (publishedSite !== undefined && !preview)) incomplete = true;
    const size = new Blob([JSON.stringify(project)]).size;
    bytes += size;
    checkpoints += result.count;
    if (preview) previews++;
    items.push({ id, name: project.name.trim() || "Untitled project", preview, checkpoints: result.count, bytes: size });
  }
  return { items, bytes, checkpoints, previews, incomplete };
}
