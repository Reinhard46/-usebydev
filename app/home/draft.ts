import { briefLimit } from "../build/brief-text";

const key = "usebydev.home-draft";
const targets = ["web", "native", "ios", "android"] as const;
export type HomeDraft = { prompt: string; starter?: string; target?: typeof targets[number] };

// This tab only. Never use a query string or read any signed-in workspace data.
export function saveHomeDraft(draft: HomeDraft) {
  try {
    if (draft.prompt || draft.starter || draft.target) sessionStorage.setItem(key, JSON.stringify(draft));
    else sessionStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function readHomeDraft(consume = false): HomeDraft | undefined {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    if (consume) sessionStorage.removeItem(key);
    const draft: HomeDraft = JSON.parse(raw);
    if (typeof draft.prompt !== "string" || draft.prompt.length > briefLimit) return;
    if (draft.starter !== undefined && (typeof draft.starter !== "string" || draft.starter.length > briefLimit)) return;
    if (draft.target !== undefined && !targets.includes(draft.target)) return;
    return draft;
  } catch {
    return;
  }
}
