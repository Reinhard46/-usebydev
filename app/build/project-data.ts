import { changeRepository, repositoryChanged, restoreRepository } from "../github/repository-url";
import { newProjects } from "./project-storage";
import { rememberNewProject } from "./project-audit";
import { Apple, Atom, CodeXml, GitBranch, Globe2, ListChecks, Monitor } from "lucide-react";
import { sameWebsiteFiles, type WebsiteFile } from "../projects/website-code-data";
import type { BriefImage } from "./brief-images";
import type { ChatTurn, DemoTurn } from "./demo-chat";
import { changeProjectTarget, includesWebsite, readDeploymentTarget, type DeploymentTarget } from "../settings/deployment/preferences";
import { defaultStack, isStackPreferences, type StackPreferences } from "../settings/stacks/preferences";
import { selectionVersion, validSelection, type PlatformSelection } from "../settings/stacks/platforms";
export { toggleTargetSelection } from "../settings/stacks/platforms";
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
export type PlanMode = typeof planOptions[number]["id"];
export type ProjectWorkspace = { generatedVersion?: string; turns: ChatTurn[]; plan: DemoTurn; completedSteps?: string[]; additionalSteps?: string[] };
export type Project = { teamCopy?: { id: string; version: number }; catalogue?: import("./catalog").Catalogue; favorite?: boolean; trashed?: boolean; folder?: string; editedAt?: number; awaitingBuild?: boolean; keepBuildName?: boolean; id: string; name: string; prompt: string; target: Target; targets?: Target[]; images?: BriefImage[]; planMode?: PlanMode; deploymentTarget?: DeploymentTarget; stackPreferences?: StackPreferences; workspace?: ProjectWorkspace; repository?: string; publishedSite?: string; unpublishedEdits?: boolean; shareWebsiteUrl?: string; favicon?: string; checkpoints?: ProjectCheckpoint[]; knowledge?: ProjectKnowledge; skills?: ProjectSkills; websiteCode?: WebsiteFile[]; websiteFolders?: string[] };
export type WorkspaceProject = Project & { workspace: ProjectWorkspace };

export function workspaceSteps(workspace: ProjectWorkspace) {
  return [...new Set([...(workspace.plan.sections.find(({ title }) => title === "Build order")?.items ?? []), ...(workspace.additionalSteps ?? [])])];
}
export type ProjectCheckpoint = {
  id: string;
  createdAt: string;
  kind: "initial" | "manual" | "chat" | "before-build" | "build" | "before-restore" | "before-clear" | "before-code";
  prompt: string;
  workspace: ProjectWorkspace;
  websiteCode?: WebsiteFile[] | null;
  websiteFolders?: string[];
};

export function createCheckpoint(project: Pick<WorkspaceProject, "prompt" | "workspace" | "websiteCode" | "websiteFolders">, kind: ProjectCheckpoint["kind"]): ProjectCheckpoint {
  const includesCode = kind === "initial" || kind === "manual" || kind === "before-restore" || kind === "before-code";
  return {
    id: crypto.randomUUID(), createdAt: new Date().toISOString(), kind, prompt: project.prompt, workspace: project.workspace,
    websiteFolders: project.websiteFolders,
    websiteCode: includesCode ? project.websiteCode ?? null : undefined,
  };
}

type PendingProject = { project: Project; original: string | undefined };
const pending = new Map<string, Map<string, PendingProject>>();

type BuildSettingsChange =
  | { deploymentTarget: DeploymentTarget; previous: string }
  | { platforms: PlatformSelection; previous: string }
  | { preferences: Partial<StackPreferences>; reset?: boolean };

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

  function saveProject(project: Project, options?: { knowledgeOnly?: boolean; changeMemory?: boolean; create?: boolean; codeOnly?: boolean }) {
    const stored = readDisk();
    const existing = stored.projects.find(item => item.id === project.id);
    const entry = unsaved.get(project.id);
    const original = JSON.stringify(existing);
    if (!existing && !options?.create && !options?.knowledgeOnly && !(entry && entry.original === undefined)) {
      return { projects: loadProjects().projects, persisted: false };
    }
    if (existing) project = {
      ...project, favorite: existing.favorite, trashed: existing.trashed, folder:existing.folder, repository: existing.repository, skills: existing.skills, stackPreferences: existing.stackPreferences,
      deploymentTarget: existing.deploymentTarget,
      target: existing.target, targets: existing.targets,
    };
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
    // A published URL points at a snapshot. Only changes to the page count as unpublished edits.
    if (project.publishedSite && existing) {
      const changed = existing.publishedSite === project.publishedSite && (
        existing.unpublishedEdits || existing.name !== project.name || existing.favicon !== project.favicon ||
        !sameWebsiteFiles(existing.websiteCode, project.websiteCode) ||
        (!project.websiteCode && (existing.prompt !== project.prompt ||
          JSON.stringify(existing.workspace?.plan) !== JSON.stringify(project.workspace?.plan)))
      );
      project = { ...project, unpublishedEdits: changed || undefined };
    }
    project = { ...project, editedAt: Date.now() };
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
    // Code has its own recoverable draft. A failed write must not become the
    // saved baseline, or get committed by a subsequent unrelated change.
    if (!options?.codeOnly && (!entry || entry.original === original)) unsaved.set(project.id, { project, original });
    return { projects: loadProjects().projects, persisted: false };
  }

  // Only update confirmed, existing projects. A rejected write must never be
  // picked up by a later chat save or placed in the visit-only project map.
  function saveBuildSettings(id: string, change: BuildSettingsChange) {
    const stored = readDisk();
    if (!stored.persisted) throw new Error("Cannot read saved projects.");
    const existing = stored.projects.find(item => item.id === id);
    if (!existing) throw new Error("Project unavailable.");
    let updated: Project;
    if ("deploymentTarget" in change) {
      updated = changeProjectTarget(existing, change.previous, change.deploymentTarget);
    } else if ("platforms" in change) {
      if (selectionVersion(existing) !== change.previous || !validSelection(change.platforms)) {
        throw new Error("The selected platforms changed.");
      }
      updated = { ...existing, target: change.platforms.target, targets: change.platforms.targets };
      if (!includesWebsite(existing) && includesWebsite(updated) && updated.deploymentTarget === undefined) {
        updated.deploymentTarget = readDeploymentTarget(projectStorageKey).value;
      }
    } else {
      const current = existing.stackPreferences;
      if (change.reset ? isStackPreferences(current) || current === undefined
        : current !== undefined && !isStackPreferences(current)) throw new Error("Check the project defaults.");
      const stackPreferences = { ...(change.reset ? defaultStack : current ?? defaultStack), ...change.preferences };
      if (!isStackPreferences(stackPreferences)) throw new Error("Invalid project defaults.");
      updated = { ...existing, stackPreferences };
    }
    persistProjects(stored.projects.map(item => item.id === id ? updated : item));
    const visit = unsaved.get(id);
    if (visit && visit.original === JSON.stringify(existing)) {
      visit.project = { ...visit.project, target: updated.target, targets: updated.targets, stackPreferences: updated.stackPreferences,
        deploymentTarget: updated.deploymentTarget };
      visit.original = JSON.stringify(updated);
    }
    return updated;
  }

  type LinkResult = Project | "missing" | "unreadable" | "conflict" | "unchanged" | "invalid";

  async function saveRepositoryLink(id: string, expected: string | undefined, next: string | undefined, signal?: AbortSignal): Promise<LinkResult> {
    function commit(): LinkResult {
      signal?.throwIfAborted();
      const stored = readDisk();
      if (!stored.persisted) return "unreadable";
      const project = stored.projects.find(item => item.id === id);
      if (!project) return "missing";
      const saved = changeRepository(project, expected, next);
      if (typeof saved === "string") return saved;
      // Never put a failed link or removal into the draft used for chat saves.
      persistProjects(stored.projects.map(item => item.id === id ? saved : item));
      const visit = unsaved.get(id);
      if (visit && visit.original === JSON.stringify(project)) {
        visit.project = { ...visit.project, repository: saved.repository };
        visit.original = JSON.stringify(saved);
      }
      window.dispatchEvent(new Event(repositoryChanged));
      return saved;
    }
    if (!projectStorageKey) return "unreadable" as const;
    return navigator.locks ? navigator.locks.request<LinkResult>("knowledge/" + projectStorageKey, { signal }, commit) : commit();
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
    if (userId) window.dispatchEvent(new Event("usebydev:backup-request"));
  }

  function organize(id: string, changes: Pick<Project,"favorite"|"trashed"|"folder">) {
    const stored = readDisk();
    if (!stored.persisted || unsaved.has(id) || !stored.projects.some(p=>p.id===id)) throw new Error("Refresh your projects first.");
    persistProjects(stored.projects.map(p=>p.id===id ? {...p, ...changes} : p));
    return loadProjects().projects;
  }

  function manageProject(expected: Project, action: "rename" | "copy" | "delete", name: string) {
    const stored = readDisk();
    const latest = stored.projects.find(p => p.id === expected.id);
    if (!stored.persisted || !latest || unsaved.has(expected.id) || JSON.stringify(latest) !== JSON.stringify(expected))
      throw new Error("This project changed. Reopen it and try again.");
    if (action === "delete") {
      if (!latest.trashed) throw new Error("Move this project to Trash first.");
      persistProjects(stored.projects.filter(p => p.id !== latest.id));
      for (const key of [".draft.", ".code-draft."]) localStorage.removeItem(projectStorageKey + key + latest.id);
    } else {
      const title = name.trim();
      if (!title || title.length > 120 || latest.trashed) throw new Error("Check the project name.");
      if (action === "copy") {
        // Copies start independent of production links, team revisions and source control.
        const id = crypto.randomUUID();
        const copy = { ...latest, id, name: title, keepBuildName: latest.awaitingBuild, editedAt: Date.now(), favorite: false, publishedSite: undefined, unpublishedEdits: undefined,
          shareWebsiteUrl: undefined, teamCopy: undefined, repository: undefined };
        persistProjects([copy, ...stored.projects]);
        void rememberNewProject(id);
      } else {
        persistProjects(stored.projects.map(p => p.id === latest.id ? {...p, name:title, keepBuildName: p.awaitingBuild, editedAt:Date.now(), unpublishedEdits: p.publishedSite && title !== p.name ? true : p.unpublishedEdits} : p));
      }
    }
    return loadProjects().projects;
  }

  function restoreProjects(backup: Project[]) {
    const current = readDisk();
    if (!current.persisted) throw new Error("Saved projects could not be read. Restore was cancelled.");
    const fresh = newProjects(current.projects, backup).filter(item => !unsaved.has(item.id));
    const restored = fresh.map(restoreRepository);
    const invalidLinks = fresh.filter((item, i) => item.repository !== undefined && !restored[i].repository).length;
    const projects = [...current.projects, ...restored];
    if (restored.length) {
      try {
        persistProjects(projects);
      } catch {
        throw new Error("This browser could not save the backup. The existing project list is intact.");
      }
    }
    return { projects: unsaved.size ? loadProjects().projects : projects, invalidLinks, count: restored.length, skipped: backup.length - restored.length };
  }

  return { organize, manageProject, projectStorageKey, userId, loadProjects, saveProject, saveRepositoryLink, saveBuildSettings, saveSkillChange, restoreProjects };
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
