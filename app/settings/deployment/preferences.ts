export const deploymentTargets = {
  local: "Local preview",
  cloudflare: "Cloudflare Workers",
  vercel: "Vercel",
  netlify: "Netlify",
} as const;

export type DeploymentTarget = keyof typeof deploymentTargets;
export const legacyDeploymentKey = "usebydev.deployment-target";
export const deploymentKeyFor = (scope: string) => legacyDeploymentKey + ".v2." + scope;

export function isDeploymentTarget(value: unknown): value is DeploymentTarget {
  return typeof value === "string" && Object.hasOwn(deploymentTargets, value);
}

export type TargetRead =
  | { state: "ready" | "empty"; value: DeploymentTarget; version: string }
  | { state: "invalid" | "unreadable"; value?: undefined; version: string };

export function targetVersion(value: unknown) {
  return JSON.stringify(value) ?? "unset";
}

export function readDeploymentTarget(scope: string | null): TargetRead {
  if (scope) {
    try {
      const raw = localStorage.getItem(deploymentKeyFor(scope));
      const version = targetVersion(raw);
      if (raw === null) return { state: "empty", value: "local", version };
      return isDeploymentTarget(raw) ? { state: "ready", value: raw, version } : { state: "invalid", version };
    } catch { /* A failed read must never be mistaken for a new account. */ }
  }
  return { state: "unreadable", version: "" };
}

// Only a deliberate import can copy a choice made before account separation.
export function previousDeploymentTarget() {
  try {
    const value = localStorage.getItem(legacyDeploymentKey);
    return isDeploymentTarget(value) ? value : undefined;
  } catch { return undefined; }
}

export function saveDeploymentTarget(scope: string, expected: string, value: DeploymentTarget) {
  const current = readDeploymentTarget(scope);
  if (!isDeploymentTarget(value) || current.state === "unreadable" || current.version !== expected) return false;
  if (current.state !== "ready" || current.value !== value) localStorage.setItem(deploymentKeyFor(scope), value);
  return true;
}

type ProjectTarget = { target: string; targets?: string[]; deploymentTarget?: unknown };

export function includesWebsite(project: ProjectTarget) {
  return (project.targets ?? [project.target]).includes("web");
}

export function projectDeployment(project: ProjectTarget, scope: string | null) {
  if (!includesWebsite(project)) return undefined;
  if (project.deploymentTarget === undefined) return readDeploymentTarget(scope).value;
  return isDeploymentTarget(project.deploymentTarget) ? project.deploymentTarget : undefined;
}

export function changeProjectTarget<T extends ProjectTarget>(project: T, expected: string, next: DeploymentTarget) {
  if (!includesWebsite(project) || !isDeploymentTarget(next) || targetVersion(project.deploymentTarget) !== expected) {
    throw new Error("Check the current deployment target.");
  }
  return { ...project, deploymentTarget: next };
}
