import type { Target } from "../../build/project-data";

export type PlatformSelection = { target: Target; targets?: Target[] };

export function incompatibleTargets(current: readonly Target[], next: Target) {
  return current.filter(id => next === "native" ? id === "ios" || id === "android"
    : (next === "ios" || next === "android") && id === "native");
}

export function validSelection({ target, targets }: PlatformSelection) {
  if (targets === undefined || targets.length === 0) return true;
  return targets.includes(target) && new Set(targets).size === targets.length
    && !targets.some(id => incompatibleTargets(targets, id).length);
}

export function toggleTargetSelection(current: readonly Target[], id: Target): Target[] {
  if (current.includes(id)) return current.filter(item => item !== id);
  const removed = incompatibleTargets(current, id);
  return [...current.filter(item => !removed.includes(item)), id];
}

export function selectionVersion({ target, targets }: PlatformSelection) {
  return JSON.stringify([target, targets ?? [target]]);
}
