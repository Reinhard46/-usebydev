import type { ChatTurn, DemoTurn } from "./demo-chat";
import type { WebsiteFile } from "../projects/website-code-data";

export type Mode = "ask" | "chat" | "plan" | "build" | "project";
export type BuildInput = {
  mode: Mode;
  prompt: string;
  reference?: string;
  brief?: string;
  platforms?: string[];
  detail?: string;
  history?: { question: string; answer: string }[];
  originalRequest?: string;
  approvedSteps?: string[];
  previous?: { html: string; css: string };
};
export type BuildResult = {
  kind: "reply" | "plan" | "site";
  message: string;
  brief: string;
  title: string;
  steps: string[];
  files?: WebsiteFile[];
  remaining: number;
};

// Preserve the first brief in long conversations without silently attaching private notes.
export function originalRequest(turns: ChatTurn[], initialBuildPrompt?: string) {
  const current = turns.filter(turn => !("undone" in turn && turn.undone));
  const first = current[0]?.question;
  // Preserve a long original brief even when it was shortened in recentChat.
  if (initialBuildPrompt !== undefined && first?.length > 1000 && first !== initialBuildPrompt) return first;
  return current.length > 6 ? first.slice(0, 1000) : undefined;
}

 export function recentChat(turns: ChatTurn[]) {
  return turns.filter(turn => !("undone" in turn && turn.undone)).slice(-6).map(turn => ({
    question: turn.question.slice(0, 1000),
    answer: ("reply" in turn ? turn.reply : turn.brief).slice(0, 1000),
  }));
}

export function buildPlan(result: BuildResult, question: string, previous?: DemoTurn): DemoTurn {
  return {
    question, brief: result.brief, revision: (previous?.revision ?? -1) + 1,
    createdAt: new Date().toISOString(),
    deploymentTarget: previous?.deploymentTarget,
    stackPreferences: previous?.stackPreferences,
    sections: [
      { title: "First version", items: [result.message] },
      { title: "Build order", ordered: true, items: result.steps },
    ],
  };
}

// Only include the last generated version. Hand-edited or imported files stay local.
export async function websiteVersion(files: WebsiteFile[]) {
  const data = new TextEncoder().encode(JSON.stringify(files));
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function generatedSource(files?: WebsiteFile[], version?: string) {
  if (!files || !version || files.length !== 2 || await websiteVersion(files) !== version) return;
  const [page, style] = files;
  if (page.path !== "index.html" || style.path !== "styles.css" || !("text" in page && "text" in style)) return;
  return { html: page.text, css: style.text };
}
