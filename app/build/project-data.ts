import { Apple, Atom, CodeXml, GitBranch, Globe2, ListChecks, Monitor } from "lucide-react";
import type { WebsiteFile } from "../projects/website-code-data";
import type { BriefImage } from "./brief-images";
import type { ChatTurn, DemoTurn } from "./demo-chat";
import type { DeploymentTarget } from "../settings/deployment/preferences";
import type { StackPreferences } from "../settings/stacks/preferences";
import type { ProjectSkills } from "./project-skills";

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
export type ProjectKnowledge = { enabled: boolean; notes: { id: string; text: string; enabled?: boolean }[] };
export const emptyKnowledge: ProjectKnowledge = { enabled: false, notes: [] };

export function activeKnowledgeNotes(knowledge?: ProjectKnowledge) {
  return knowledge?.enabled ? knowledge.notes.filter((note) => note.enabled !== false).map(({ text }) => text) : [];
}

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

export const projectStorageKey = "usebydev.projects.v1";
const unsavedProjects = new Map<string, Project>();

export function loadProjects() {
  try {
    const saved: Project[] = JSON.parse(localStorage.getItem(projectStorageKey) ?? "[]");
    if (!Array.isArray(saved)) throw new Error("Invalid project list");
    return { projects: [...unsavedProjects.values(), ...saved.filter(({ id }) => !unsavedProjects.has(id))], persisted: true };
  } catch {
    return { projects: [...unsavedProjects.values()], persisted: false };
  }
}

export function saveProject(project: Project) {
  const stored = loadProjects();
  const projects = stored.projects.some(({ id }) => id === project.id)
    ? stored.projects.map((previous) => previous.id === project.id ? project : previous)
    : [project, ...stored.projects];
  if (stored.persisted) {
    try {
      persistProjects(projects);
      return { projects, persisted: true };
    } catch {
      // Keep changes available during client-side navigation when storage is full.
    }
  }
  unsavedProjects.set(project.id, project);
  return { projects, persisted: false };
}

function persistProjects(projects: Project[]) {
  localStorage.setItem(projectStorageKey, JSON.stringify(projects));
  unsavedProjects.clear();
}

export function restoreProjects(backup: Project[]) {
  const current = loadProjects();
  if (!current.persisted) throw new Error("Saved projects could not be read. Restore was cancelled.");
  const ids = new Set(current.projects.map(({ id }) => id));
  const restored = backup.filter(({ id }) => {
    if (ids.has(id)) return false;
    ids.add(id);
    return true;
  });
  const projects = [...current.projects, ...restored];
  if (restored.length) {
    try {
      persistProjects(projects);
    } catch {
      throw new Error("This browser could not save the backup. The existing project list is intact.");
    }
  }
  return { projects, count: restored.length, skipped: backup.length - restored.length };
}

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
