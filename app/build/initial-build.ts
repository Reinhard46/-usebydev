import { elapsed, type BuildTiming } from "./build-time";
import { useSyncExternalStore } from "react";
import { buildPlan, recentChat, websiteVersion } from "./ai";
import { BuildProblem, requestBuild } from "./use-builder";
import type { ProjectStore, WorkspaceProject } from "./project-data";

type Job = BuildTiming & { stage?: import("../api/build/progress").Stage; size?: number } & ({ controller: AbortController; saving?: boolean } | { error: string });
const jobs = new Map<string, Job>();
const listeners = new Set<() => void>();
const identify = (user: string | null, id: string) => JSON.stringify([user, id]);
function notify() { for (const listener of listeners) listener(); }
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useInitialBuild(user: string | null, id: string) {
  const key = identify(user, id);
  const job = useSyncExternalStore(subscribe, () => jobs.get(key), () => undefined);
  return {
    job,
    running: !!job && "controller" in job,
    error: job && "error" in job ? job.error : "",
    stop() {
      if (job && "controller" in job && jobs.get(key) === job) {
        jobs.set(key, { startedAt: job.startedAt, elapsedMs: elapsed(job), error: "Build stopped. Your project and plan are saved." });
        job.controller.abort();
        notify();
      }
    },
  };
}

// Only explicit clicks start paid requests. Remounting, refreshing or restoring a draft cannot start one.
export function startInitialBuild(store: ProjectStore, project: WorkspaceProject) {
  const user = store.userId;
  if (!user || !project.awaitingBuild || project.websiteCode) return;
  const key = identify(user, project.id);
  const previous = jobs.get(key);
  if (previous && "controller" in previous) return;
  let job: Job & { controller: AbortController } = { controller: new AbortController(), startedAt: performance.now() };
  const current = () => jobs.get(key) === job;
  jobs.set(key, job);
  notify();

  function readDraft() {
    const latest = store.loadProjects().projects.find(entry => entry.id === project.id);
    if (!latest?.workspace || latest.trashed || !latest.awaitingBuild || latest.websiteCode ||
        latest.prompt !== project.prompt || latest.planMode !== project.planMode ||
        latest.target !== project.target || JSON.stringify(latest.targets) !== JSON.stringify(project.targets) ||
        JSON.stringify(latest.workspace.plan) !== JSON.stringify(project.workspace.plan)) {
      throw new BuildProblem("The draft changed. Open the latest version before building.");
    }
    return { ...latest, workspace: latest.workspace };
  }

  async function run(account: string) {
    // Reject an outdated retry before reserving another AI request.
    readDraft();
    const { plan, turns } = project.workspace;
    const result = await requestBuild(account, {
      mode: "build", prompt: plan.brief.slice(0, 4000), brief: plan.brief.slice(0, 4000),
      platforms: project.targets ?? [project.target], detail: project.planMode,
      history: recentChat(turns),
    }, job.controller.signal, (stage,size) => {
      if (!current()) return;
      job = { ...job, stage, size };
      jobs.set(key,job);
      notify();
    });
    if (!current()) return;
    if (result.kind !== "site" || !result.files) throw new Error();
    job = { ...job, saving: true };
    jobs.set(key, job);
    notify();
    const generatedVersion = await websiteVersion(result.files);
    if (!current()) return;
    const latest = readDraft();
    const intro = plan.sections[0];
    const originalReply = intro?.title === "First version" ? intro.items[0] : undefined;
    const built = { ...buildPlan(result, plan.question, plan), buildMs: elapsed(job),
      originalReply: originalReply !== result.message ? originalReply : undefined };
    const messages = latest.workspace.turns;
    const index = messages.findLastIndex(turn => "sections" in turn && turn.question === plan.question && turn.brief === plan.brief);
    const workspace = { ...latest.workspace, plan: built, generatedVersion,
      turns: index < 0 ? [...messages, built] : messages.map((turn, i) => i === index ? built : turn) };
    store.saveProject({ ...latest, awaitingBuild: undefined, workspace,
      name: latest.name === project.name ? result.title.slice(0, 54) : latest.name,
      prompt: result.brief, websiteCode: result.files,
      checkpoints: latest.checkpoints?.map(point => point.kind === "initial"
        ? { ...point, workspace, prompt: result.brief, websiteCode: result.files } : point),
    });
    jobs.delete(key);
    notify();
  }

  return run(user).catch(error => {
    if (!current()) return;
    jobs.set(key, { startedAt: job.startedAt, elapsedMs: elapsed(job), error: error instanceof BuildProblem ? error.message :
      "The build was interrupted. Retry here with the same plan." });
    notify();
  });
}
