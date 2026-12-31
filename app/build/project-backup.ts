import { parseWebsiteFiles, validWebsiteFolders } from "../projects/website-code-data";
import { isDeploymentTarget } from "../settings/deployment/preferences";
import { isStackPreferences } from "../settings/stacks/preferences";
import { validSelection } from "../settings/stacks/platforms";
import { isProjectSkills } from "./project-skills";
import { isProjectKnowledge } from "./knowledge";
import { downloadFile, downloadJson, targets } from "./project-data";
import type { ProjectStore } from "./project-data";
import { legacyProjectKey, selectProjects } from "./project-storage";
import type { Project } from "./project-data";
import { projectIssues } from "./project-smart-assistant";

const format = "usebydev-project-backup";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isList(value: unknown, matches: (item: unknown) => boolean) {
  return Array.isArray(value) && value.every(matches);
}

function isTarget(value: unknown): value is Project["target"] {
  return targets.some(({ id }) => id === value);
}

function hasValidPreferences(value: Record<string, unknown>) {
  const { deploymentTarget, stackPreferences } = value;
  return (deploymentTarget === undefined || (isString(deploymentTarget) && isDeploymentTarget(deploymentTarget)))
    && (stackPreferences === undefined || isStackPreferences(stackPreferences));
}

export function isPlan(value: unknown) {
  return isRecord(value) && isString(value.question) && isString(value.brief) && typeof value.revision === "number"
    && (value.createdAt === undefined || isString(value.createdAt)) && hasValidPreferences(value)
    && isList(value.sections, (section) => isRecord(section) && isString(section.title) && isList(section.items, isString)
      && (section.ordered === undefined || typeof section.ordered === "boolean"));
}

function isChatTurn(value: unknown) {
  if (!isRecord(value) || !("reply" in value)) return isPlan(value);
  return (value.changedFiles === undefined || isList(value.changedFiles, isString))
    && (value.generatedSite === undefined || typeof value.generatedSite === "boolean")
    && (value.buildMs === undefined || (typeof value.buildMs==="number" && Number.isFinite(value.buildMs) && value.buildMs>=0))
    && isString(value.question) && isString(value.reply) && isString(value.createdAt)
    && (value.readyForPlan === undefined || typeof value.readyForPlan === "boolean")
    && (value.issue === undefined || projectIssues.some(({ id }) => id === value.issue))
    && (value.previewSteps === undefined || isList(value.previewSteps, isString))
    && (value.previewChanged === undefined || typeof value.previewChanged === "boolean");
}

function isWorkspace(value: unknown) {
  return isRecord(value) && isPlan(value.plan) && isList(value.turns, isChatTurn)
    && (value.completedSteps === undefined || isList(value.completedSteps, isString))
    && (value.additionalSteps === undefined || isList(value.additionalSteps, isString));
}

function isCheckpoint(value: unknown) {
  return isRecord(value) && isString(value.id) && isString(value.prompt) && isString(value.createdAt)
    && (value.websiteFolders === undefined || validWebsiteFolders(value.websiteFolders))
    && ["initial", "before-code", "manual", "chat", "before-build", "build", "before-restore", "before-clear"].some((kind) => kind === value.kind)
    && isWorkspace(value.workspace) && (value.websiteCode == null || Boolean(parseWebsiteFiles(value.websiteCode)));
}

import { validCatalogue } from "./catalog";

function isProject(value: unknown): value is Project {
  if (!isRecord(value) || !isString(value.id) || !/^[a-z0-9_-]{1,128}$/i.test(value.id) || !isString(value.name)
    || !isString(value.prompt) || !isTarget(value.target) || !hasValidPreferences(value)) return false;
  const { checkpoints, images, knowledge, planMode, skills, targets, websiteCode, workspace } = value;
  return (value.catalogue===undefined || validCatalogue(value.catalogue))
    && (value.favorite===undefined || typeof value.favorite==="boolean")
    && (value.unpublishedEdits===undefined || typeof value.unpublishedEdits==="boolean")
    && (value.trashed===undefined || typeof value.trashed==="boolean")
    && (value.folder===undefined || (isString(value.folder) && value.folder.length <= 60))
    && (value.editedAt===undefined || typeof value.editedAt==="number")
    && (workspace === undefined || isWorkspace(workspace))
    && (targets === undefined || (isList(targets, isTarget) && validSelection({ target: value.target, targets: targets as Project["targets"] })))
    && (planMode === undefined || planMode === "quick" || planMode === "detailed")
    && (skills === undefined || isProjectSkills(skills))
    && (checkpoints === undefined || isList(checkpoints, isCheckpoint))
    && (value.websiteFolders === undefined || validWebsiteFolders(value.websiteFolders))
    && (websiteCode === undefined || Boolean(parseWebsiteFiles(websiteCode)))
    && (images === undefined || isList(images, (image) => isRecord(image) && isString(image.id)
      && isString(image.name) && isString(image.src) && /^data:image\/(jpeg|png|webp);base64,/.test(image.src)))
    && (knowledge === undefined || isProjectKnowledge(knowledge))
    && [value.repository, value.publishedSite, value.shareWebsiteUrl, value.favicon].every((entry) => entry === undefined || isString(entry));
}

export function inspectProjects(rows: unknown[]) {
  const projects = rows.filter(isProject);
  return { projects, damaged: rows.length - projects.length };
}

export function downloadProjectBackup(store: ProjectStore) {
  const saved = store.loadProjects();
  if (!saved.persisted && !saved.damaged) throw new Error("Saved projects could not be read. No backup was created.");
  const { projects, damaged } = inspectProjects(saved.projects);
  if (!projects.length) throw new Error("No valid projects could be backed up. Your original data is unchanged.");
  downloadJson({ format, version: 1, projects }, "usebydev-project-backup.json");
  return { count: projects.length, damaged: saved.damaged + damaged };
}

// Keep unreadable data separate from normal backups. Never export another account's store.
export function downloadRecoveryCopy(store: ProjectStore) {
  if (!store.projectStorageKey) throw new Error("Check your account first.");
  const raw = localStorage.getItem(store.projectStorageKey);
  if (!raw) throw new Error("No saved data is available to recover.");
  downloadFile(new Blob([raw], { type: "text/plain" }), "usebydev-project-recovery.txt");
}

const movedKey = legacyProjectKey + ".copied";

function copiedIds() {
  const list: unknown = JSON.parse(localStorage.getItem(movedKey) ?? "[]");
  if (!Array.isArray(list) || !list.every(isString)) throw new Error();
  return new Set<string>(list);
}

export function legacyProjects() {
  const rows: unknown = JSON.parse(localStorage.getItem(legacyProjectKey) ?? "[]");
  if (!Array.isArray(rows)) throw new Error();
  const copied = copiedIds();
  const { projects, damaged } = inspectProjects(rows);
  return { projects: projects.filter(p => !copied.has(p.id)), damaged };
}

export function copyOlderProjects(store: ProjectStore, ids: Set<string>) {
  if (!store.userId || !ids.size) throw new Error("Sign in and select your own projects first.");
  const chosen = selectProjects(legacyProjects().projects, ids);
  if (!chosen.length) throw new Error("Those projects are no longer available to copy.");
  const current = store.loadProjects();
  const existing = new Set(current.projects.map(p => p.id));
  const result = store.restoreProjects(chosen);
  const copied = copiedIds();
  for (const item of chosen) if (!existing.has(item.id)) copied.add(item.id);
  try {
    localStorage.setItem(movedKey, JSON.stringify([...copied]));
    return { ...result, tracked: true };
  } catch {
    return { ...result, tracked: false };
  }
}

export async function readProjectBackup(file: File) {
  let backup: unknown;
  try {
    backup = JSON.parse(await file.text());
  } catch {
    throw new Error("Choose a valid Usebydev project backup.");
  }
  if (!isRecord(backup) || backup.format !== format || backup.version !== 1
    || !Array.isArray(backup.projects) || !backup.projects.every(isProject)) {
    throw new Error("Choose a valid Usebydev project backup.");
  }
  return backup.projects as Project[];
}
