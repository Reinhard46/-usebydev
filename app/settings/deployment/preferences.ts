export const deploymentTargets = {
  local: "Local preview",
  cloudflare: "Cloudflare Workers",
  vercel: "Vercel",
  netlify: "Netlify",
} as const;

export type DeploymentTarget = keyof typeof deploymentTargets;
export const deploymentTargetKey = "usebydev.deployment-target";

export function isDeploymentTarget(value: string | null): value is DeploymentTarget {
  return value !== null && Object.hasOwn(deploymentTargets, value);
}

export function loadDeploymentTarget(): DeploymentTarget {
  try {
    const saved = localStorage.getItem(deploymentTargetKey);
    if (isDeploymentTarget(saved)) return saved;
  } catch {
    // The local preview is available without browser storage.
  }
  return "local";
}
