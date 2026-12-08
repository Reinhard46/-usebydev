import { parseWebsiteFiles } from "../projects/website-code-data";
import { isDeploymentTarget } from "../settings/deployment/preferences";
import { isBackendPreference } from "../settings/stacks/preferences";
import { downloadJson, loadProjects, restoreProjects, targets } from "./project-data";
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

function isTarget(value: unknown) {
  return targets.some(({ id }) => id === value);
}

function hasValidPreferences(value: Record<string, unknown>) {
  const { deploymentTarget, stackPreferences } = value;
  return (deploymentTarget === undefined || (isString(deploymentTarget) && isDeploymentTarget(deploymentTarget)))
    && (stackPreferences === undefined || (
      isRecord(stackPreferences) && isBackendPreference(stackPreferences.backend) && typeof stackPreferences.strictTypeScript === "boolean"
    ));
}

function isPlan(value: unknown) {
  return isRecord(value) && isString(value.question) && isString(value.brief) && typeof value.revision === "number"
    && (value.createdAt === undefined || isString(value.createdAt)) && hasValidPreferences(value)
    && isList(value.sections, (section) => isRecord(section) && isString(section.title) && isList(section.items, isString)
      && (section.ordered === undefined || typeof section.ordered === "boolean"));
}

function isChatTurn(value: unknown) {
  if (!isRecord(value) || !("reply" in value)) return isPlan(value);
  return isString(value.question) && isString(value.reply) && isString(value.createdAt)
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
    && ["initial", "manual", "chat", "before-build", "build", "before-restore", "before-clear"].some((kind) => kind === value.kind)
    && isWorkspace(value.workspace) && (value.websiteCode == null || Boolean(parseWebsiteFiles(value.websiteCode)));
}

function isProject(value: unknown): value is Project {
  if (!isRecord(value) || !isString(value.id) || !/^[a-z0-9_-]{1,128}$/i.test(value.id) || !isString(value.name)
    || !isString(value.prompt) || !isTarget(value.target) || !hasValidPreferences(value)) return false;
  const { checkpoints, images, knowledge, planMode, skills, targets, websiteCode, workspace } = value;
  return (workspace === undefined || isWorkspace(workspace))
    && (targets === undefined || isList(targets, isTarget))
    && (planMode === undefined || planMode === "quick" || planMode === "detailed")
    && (skills === undefined || (isRecord(skills) && isList(skills.disabled, isString)
      && isList(skills.custom, (skill) => isRecord(skill) && isString(skill.id) && isString(skill.name) && isString(skill.instructions))))
    && (checkpoints === undefined || isList(checkpoints, isCheckpoint))
    && (websiteCode === undefined || Boolean(parseWebsiteFiles(websiteCode)))
    && (images === undefined || isList(images, (image) => isRecord(image) && isString(image.id)
      && isString(image.name) && isString(image.src) && /^data:image\/(jpeg|png|webp);base64,/.test(image.src)))
    && (knowledge === undefined || (isRecord(knowledge) && typeof knowledge.enabled === "boolean"
      && isList(knowledge.notes, (note) => isRecord(note) && isString(note.id) && isString(note.text)
        && (note.enabled === undefined || typeof note.enabled === "boolean"))))
    && [value.repository, value.publishedSite, value.shareWebsiteUrl, value.favicon].every((entry) => entry === undefined || isString(entry));
}

export function downloadProjectBackup() {
  const { projects, persisted } = loadProjects();
  if (!persisted) throw new Error("Saved projects could not be read.");
  downloadJson({ format, version: 1, projects }, "usebydev-project-backup.json");
}

export async function restoreProjectBackup(file: File) {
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
  return restoreProjects(backup.projects);
}
