import { newProjects } from "./project-storage";
import { rememberNewProject } from "./project-audit";
import { Apple, Atom, CodeXml, GitBranch, Globe2, ListChecks, Monitor } from "lucide-react";
import type { WebsiteFile } from "../projects/website-code-data";
import type { BriefImage } from "./brief-images";
import type { ChatTurn, DemoTurn } from "./demo-chat";
import type { DeploymentTarget } from "../settings/deployment/preferences";
import type { StackPreferences } from "../settings/stacks/preferences";
import { changeSkills, type ProjectSkills, type SkillChange } from "./project-skills";
import { isProjectKnowledge, type ProjectKnowledge } from "./knowledge";

export const targets = [
  { id: "web", name: "Website", action: "Create a website", stack: "Next.js · React · TypeScript · Tailwind · Lucide", icon: Globe2 },
  { id: "native", name: "Native app", action: "Create a native app", stack: "React Native · TypeScript", icon: Atom },
  { id: "ios", name: "iOS · Swift", action: "Create an iOS app in Swift", stack: "Swift · SwiftUI", icon: Apple },
  { id: "android", name: "Android · Kotlin", action: "Create an Android app in Kotlin", stack: "Kotlin · Jetpack Compose", icon: CodeXml },
  { id: "desktop", name: "Desktop", stack: "Tauri · macOS and Windows", icon: Monitor },
] as const;

export const planOptions = [
  { id: "quick", label: "Quick plan", badge: "Q", description: "Short implementation plan in chat", icon: ListChecks },
  { id: "detailed", label: "Detailed plan", badge: "D", description: "Concise pages, features, data and security plan", icon: GitBranch },
] as const;

export type Target = typeof targets[number]["id"];
const platformSpecificMobileTargets: readonly Target[] = ["ios", "android"];

export function toggleTargetSelection(current: readonly Target[], id: Target): Target[] {
  if (current.includes(id)) return current.filter((item) => item !== id);
  const compatible = id === "native"
    ? current.filter((item) => !platformSpecificMobileTargets.includes(item))
    : platformSpecificMobileTargets.includes(id)
      ? current.filter((item) => item !== "native")
      : current;
  return [...compatible, id];
}

export type PlanMode = typeof planOptions[number]["id"];
export type ProjectWorkspace = { turns: ChatTurn[]; plan: DemoTurn; completedSteps?: string[]; additionalSteps?: string[] };
export type Project = { id: string; name: string; prompt: string; target: Target; targets?: Target[]; images?: BriefImage[]; planMode?: PlanMode; deploymentTarget?: DeploymentTarget; stackPreferences?: StackPreferences; workspace?: ProjectWorkspace; repository?: string; publishedSite?: string; shareWebsiteUrl?: string; favicon?: string; checkpoints?: ProjectCheckpoint[]; knowledge?: ProjectKnowledge; skills?: ProjectSkills; websiteCode?: WebsiteFile[] };
export type WorkspaceProject = Project & { workspace: ProjectWorkspace };

export function workspaceSteps(workspace: ProjectWorkspace) {
  return [...new Set([...(workspace.plan.sections.find(({ title }) => title === "Build order")?.items ?? []), ...(workspace.additionalSteps ?? [])])];
}
export type ProjectCheckpoint = {
  id: string;
  createdAt: string;
  kind: "initial" | "manual" | "chat" | "before-build" | "build" | "before-restore" | "before-clear";
  prompt: string;
  workspace: ProjectWorkspace;
  websiteCode?: WebsiteFile[] | null;
};

export function createCheckpoint(project: Pick<WorkspaceProject, "prompt" | "workspace" | "websiteCode">, kind: ProjectCheckpoint["kind"]): ProjectCheckpoint {
  const includesCode = kind === "initial" || kind === "manual" || kind === "before-restore";
  return {
    id: crypto.randomUUID(), createdAt: new Date().toISOString(), kind, prompt: project.prompt, workspace: project.workspace,
    websiteCode: includesCode ? project.websiteCode ?? null : undefined,
  };
}

type PendingProject = { project: Project; original: string | undefined };
const pending = new Map<string, Map<string, PendingProject>>();

export function projectStore(projectStorageKey: string | null, userId: string | null) {
  const unsaved = (projectStorageKey && pending.get(projectStorageKey)) || new Map<string, PendingProject>();
  if (projectStorageKey) pending.set(projectStorageKey, unsaved);

  function readDisk() {
    try {
      if (!projectStorageKey) throw new Error("Project storage unavailable.");
      const saved: Project[] = JSON.parse(localStorage.getItem(projectStorageKey) ?? "[]");
      if (!Array.isArray(saved)) throw new Error("Invalid project list");
      const usable = saved.filter(item => item && typeof item.id === "string"
        && typeof item.name === "string" && typeof item.prompt === "string" && typeof item.target === "string");
      const damaged = saved.length - usable.length;
      return { projects: usable, persisted: !damaged, damaged };
    } catch {
      return { projects: [] as Project[], persisted: false, damaged: 0 };
    }
  }

  // A visit-only project is a view overlay, never the source for writing a different project.
  function loadProjects() {
    const stored = readDisk();
    if (!unsaved.size) return stored;
    const projects = [...stored.projects];
    for (const [id, entry] of unsaved) {
      const index = projects.findIndex(item => item.id === id);
      if (stored.persisted && JSON.stringify(projects[index]) !== entry.original) continue;
      if (index === -1) projects.unshift(entry.project);
      else projects[index] = entry.project;
    }
    return { ...stored, projects };
  }

  function saveProject(project: Project, options?: { knowledgeOnly?: boolean; changeMemory?: boolean }) {
    const stored = readDisk();
    const existing = stored.projects.find(item => item.id === project.id);
    const entry = unsaved.get(project.id);
    const original = JSON.stringify(existing);
    if (existing) project = { ...project, skills: existing.skills };
    if (options?.knowledgeOnly) {
      // The editor owns the retry draft. Never put a failed edit in the shared pending map.
      if (!stored.persisted || !existing || entry || !isProjectKnowledge(project.knowledge)
        || (existing.knowledge !== undefined && !isProjectKnowledge(existing.knowledge))) {
        throw new Error("Project unavailable for knowledge changes.");
      }
      project = { ...existing, knowledge: project.knowledge };
    } else if (existing && !options?.changeMemory) {
      // Updates to other features can originate from an older view of the project.
      project = { ...project, knowledge: existing.knowledge };
    }
    if (stored.persisted && (!entry || entry.original === original)) {
      const projects = existing
        ? stored.projects.map((previous) => previous.id === project.id ? project : previous)
        : [project, ...stored.projects];
      try {
        persistProjects(projects);
        unsaved.delete(project.id);
        if (!existing) void rememberNewProject(project.id);
        return { projects: unsaved.size ? loadProjects().projects : projects, persisted: true };
      } catch {
        if (options?.knowledgeOnly) throw new Error("Project write failed.");
      }
    }
    if (!entry || entry.original === original) unsaved.set(project.id, { project, original });
    return { projects: loadProjects().projects, persisted: false };
  }

  async function saveSkillChange(id: string, change: SkillChange, signal?: AbortSignal) {
    if (!projectStorageKey) throw new Error("Project storage unavailable.");
    function commit() {
      signal?.throwIfAborted();
      const stored = readDisk();
      if (!stored.persisted) throw new Error("Projects need recovery.");
      const project = stored.projects.find(item => item.id === id);
      if (!project) return "Project unavailable. Choose another project.";
      const skills = changeSkills(project.skills, change);
      if (typeof skills === "string") return skills;

      // A failed write leaves the editor in charge of its draft. Never queue the whole
      // project, which could make another action publish an unconfirmed change.
      const saved = { ...project, skills };
      persistProjects(stored.projects.map(item => item.id === id ? saved : item));
      const visit = unsaved.get(id);
      if (visit && visit.original === JSON.stringify(project)) {
        // Keep unrelated visit-only work in memory, separate from this write.
        visit.project = { ...visit.project, skills };
        visit.original = JSON.stringify(saved);
      }
    }
    // Share the lock used by Knowledge, since both features write the same project list.
    return navigator.locks ? navigator.locks.request("knowledge/" + projectStorageKey, commit) : commit();
  }

  function persistProjects(projects: Project[]) {
    if (!projectStorageKey) throw new Error("Project storage unavailable.");
    localStorage.setItem(projectStorageKey, JSON.stringify(projects));
  }

  function restoreProjects(backup: Project[]) {
    const current = readDisk();
    if (!current.persisted) throw new Error("Saved projects could not be read. Restore was cancelled.");
    const restored = newProjects(current.projects, backup).filter(item => !unsaved.has(item.id));
    const projects = [...current.projects, ...restored];
    if (restored.length) {
      try {
        persistProjects(projects);
      } catch {
        throw new Error("This browser could not save the backup. The existing project list is intact.");
      }
    }
    return { projects: unsaved.size ? loadProjects().projects : projects, count: restored.length, skipped: backup.length - restored.length };
  }

  return { projectStorageKey, userId, loadProjects, saveProject, saveSkillChange, restoreProjects };
}

export type ProjectStore = ReturnType<typeof projectStore>;

export function projectPlatforms(project: Project) {
  return targets.filter(({ id }) => (project.targets ?? [project.target]).includes(id));
}

export function downloadProject(project: Project) {
  const platforms = projectPlatforms(project).map(({ id, stack }) => ({ id, stack }));
  const stack = (platforms.find(({ id }) => id === project.target) ?? platforms[0])?.stack;
  const { checkpoints, knowledge, ...brief } = project;
  downloadJson({ ...brief, stack, platforms }, "usebydev-project-brief.json");
}

export function downloadJson(data: unknown, filename: string) {
  downloadFile(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), filename);
}

export function downloadFile(file: Blob, filename: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
