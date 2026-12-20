import { elapsed, type BuildTiming } from "./build-time";
import { useLayoutEffect, useRef, useState } from "react";
import type { BuildInput, BuildResult } from "./ai";

// A new project outlives the composer that started it. The caller owns cancellation.
const editTimeout = "The edit timed out. Your preview is unchanged. Send again to retry.";
export class BuildProblem extends Error {}
export async function requestBuild(user: string, input: BuildInput, signal: AbortSignal): Promise<BuildResult> {
  const editing = input.mode === "project" && input.previous;
  const response = await fetch("/api/build", {
    method: "POST", cache: "no-store", redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(editing ? 50_000 : 110_000)]),
    headers: { "Content-Type": "application/json", "X-Build-Account": encodeURIComponent(user) },
    body: JSON.stringify(input),
  });
  if (editing && [504,524].includes(response.status)) throw new BuildProblem(editTimeout);
  if ([504,524].includes(response.status)) throw new BuildProblem("The build timed out. Try again with a shorter brief.");
  const result = await response.json();
  if (!response.ok) {
    throw new BuildProblem(typeof result?.error === "string" ? result.error : "Could not finish. Try again.");
  }
  if (!result || !["reply", "site", "plan"].includes(result.kind) || typeof result.message !== "string" ||
      (result.kind === "site" && !result.files?.length)) throw new Error();
  return result;
}

export function useBuilder(user: string | null, scope: string, context: unknown[]) {
  const request = useRef<AbortController | null>(null);
  const [activity, setActivity] = useState<(BuildTiming & {
    prompt: string; mode: BuildInput["mode"]; saving?: boolean;
  })>();
  const [building, setBuilding] = useState(false);
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState("");
  const signature = JSON.stringify(context);
  const current = useRef(signature);
  useLayoutEffect(() => { current.current = signature; }, [signature]);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    setActivity(undefined);
    setBuilding(false);
    setPending(false);
    setNote("");
    return () => {
      mounted.current = false;
      request.current?.abort();
      request.current = null;
    };
  }, [scope, user]);

  function freeze() {
    const now = performance.now();
    setActivity(value => value && { ...value, elapsedMs: elapsed(value, now) });
  }

  function cancel() {
    freeze();
    request.current?.abort();
    request.current = null;
    setPending(false);
    setNote("Stopped. Your draft is still here.");
  }

  async function send(input: BuildInput, apply: (result: BuildResult, valid: () => boolean, timing: BuildTiming) => void | Promise<void>) {
    if (request.current || !mounted.current || current.current !== signature) return;
    if (!user) { setNote("Sign in with a verified email to use AI Build."); return; }
    const controller = new AbortController();
    const timing = { startedAt: performance.now() };
    setActivity({ ...timing, prompt: input.prompt, mode: input.mode });
    request.current = controller;
    const active = () => request.current === controller;
    // The reply itself may change the draft, so check only before applying it.
    let stale = false;
    function valid() {
      if (current.current !== signature) stale = true;
      return active() && !stale;
    }
    setBuilding(input.mode === "build");
    setPending(true);
    setNote(input.mode === "build" ? "Building your preview…" : "Working on your message…");
    try {
      const result = await requestBuild(user, input, controller.signal);
      if (!valid()) return;
      setNote(result.remaining <= 3 ? `${result.remaining} requests left today.` : "");
      if (result.files) setActivity(value => value && { ...value, saving: true });
      await apply(result, valid, timing);
      if (active() && !stale) setBuilding(false);
    } catch (error) {
      if (active()) setNote(input.mode === "project" && input.previous && error instanceof DOMException && error.name === "TimeoutError"
        ? editTimeout : error instanceof BuildProblem ? error.message : "Could not finish. Your draft is here. Try again.");
    } finally {
      if (active()) {
        if (stale) setNote("The draft changed. Send again when ready.");
        freeze();
        request.current = null;
        setPending(false);
      }
    }
  }

  return { pending, building, activity, note, send, cancel, setNote, dismiss: () => setBuilding(false) };
}
