export type ProjectStatus = "Draft" | "Live" | "Failed" | "Unknown";
export type DirectoryRow = {
  id: string;
  name: string;
  owner: string;
  platform: string;
  updated: number;
  status: ProjectStatus;
  source: "Backup" | "Studio";
};
export type Project = Omit<DirectoryRow, "source"> & {
  source: DirectoryRow["source"] | "This browser" | "Backup file";
  alternateName?: string;
  created: number;
  preview: string;
  history: { status: ProjectStatus; at: number }[];
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function label(value: unknown) {
  return typeof value === "string" ? value.trim().slice(0, 256) : "";
}

function time(value: unknown) {
  const n = typeof value === "number" ? (value < 1e11 ? value * 1000 : value) : Date.parse(label(value));
  return n > 0 && Number.isFinite(new Date(n).getTime()) ? n : 0;
}

function status(value: unknown): ProjectStatus {
  switch (label(value).toLowerCase()) {
    case "live": case "published": case "deployed": case "ready": case "success": case "succeeded": return "Live";
    case "error": case "failed": case "failure": return "Failed";
    case "draft": case "unpublished": return "Draft";
    default: return "Unknown";
  }
}

function parseProject(item: unknown, source: "This browser" | "Backup file"): Project | null {
  const row = record(item);
  const id = typeof row.id === "number" && Number.isSafeInteger(row.id) ? String(row.id) : label(row.id);
  const name = label(row.name) || label(row.title);
  if (!id || !name) return null;
  const history = (Array.isArray(row.deployments) ? row.deployments : []).map(entry => {
    const d = record(entry);
    return { status: status(d.status ?? d.state), at: time(d.updatedAt ?? d.deployedAt ?? d.createdAt ?? d.at) };
  }).sort((a, b) => b.at - a.at);
  const current = row.deploymentStatus ?? record(row.deployment).status ?? history[0]?.status ?? row.status;
  const platform = label(row.platform) || label(row.target) || label(row.type);
  const draft = row.isPublished === false || (!!row.target && !row.publishedSite && !row.shareWebsiteUrl);
  const image = row.preview ?? row.thumbnail ?? row.previewImage;
  const checkpoints = Array.isArray(row.checkpoints) ? row.checkpoints : [];
  const latest = checkpoints.reduce<number>((n, c) => Math.max(n, time(record(c).createdAt)), 0);
  return {
    id, name, platform, source, history,
    owner: label(row.ownerName) || label(record(row.owner).name) || label(row.owner) || label(record(row.team).name) || label(row.team),
    created: time(row.createdAt),
    updated: Math.max(time(row.updatedAt), latest) || time(row.createdAt),
    status: current == null && draft ? "Draft" : status(current),
    preview: typeof image === "string" && image.length <= 500000 && /^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(image) ? image : "",
  };
}

export function mergeProjects(rows: DirectoryRow[], owner: string, local: unknown) {
  const projects = new Map<string, Project>();
  const key = (p: Project) => JSON.stringify([p.owner, p.source === "Studio", p.id]);
  for (const row of rows) {
    const project: Project = { ...row, created: 0, preview: "", history: [] };
    projects.set(key(project), project);
  }
  let damaged = !Array.isArray(local);
  if (Array.isArray(local)) {
    for (const item of local) {
      const project = parseProject(item, "This browser");
      if (!project) { damaged = true; continue; }
      project.owner = owner;
      const saved = projects.get(key(project));
      if (!saved) {
        projects.set(key(project), project);
        continue;
      }
      // Browser edits can precede the next backup. Keep the server's owner and
      // deployment status, and make both names searchable when the copies differ.
      const newer = project.updated > saved.updated;
      if (project.name !== saved.name) {
        saved.alternateName = newer ? saved.name : project.name;
      }
      if (newer) {
        saved.name = project.name;
        saved.platform = project.platform || saved.platform;
        saved.updated = project.updated;
        saved.source = "This browser";
      }
      saved.preview ||= project.preview;
      saved.created ||= project.created;
    }
  }
  return { projects: Array.from(projects.values()), damaged };
}

export async function readProjectFile(file: File): Promise<Project[]> {
  if (file.size > 100 * 1024 * 1024) throw new Error("File too large");
  const data: unknown = JSON.parse(await file.text());
  const root = record(data);
  const entries = Array.isArray(data) ? data : root.projects ?? record(root.data).projects ?? (root.project ? [root.project] : null);
  if (!Array.isArray(entries) || entries.length > 10000) throw new Error("Invalid backup");
  const ids = new Set<string>();
  return entries.map(item => {
    const project = parseProject(item, "Backup file");
    if (!project || ids.has(project.id)) throw new Error("Invalid project");
    ids.add(project.id);
    return project;
  });
}
