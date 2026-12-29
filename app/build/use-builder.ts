import type { Progress, Stage } from "../api/build/progress";
import { elapsed, type BuildTiming } from "./build-time";
import { useLayoutEffect, useRef, useState } from "react";
import type { BuildInput, BuildResult } from "./ai";

// A new project outlives the composer that started it. The caller owns cancellation.
const editTimeout = "The edit timed out. Your preview is unchanged. Send again to retry.";
export class BuildProblem extends Error {
  readonly dailyLimit: boolean;
  constructor(message: string, dailyLimit = false) { super(message); this.dailyLimit = dailyLimit; }
}
export async function readBuildStream(body: ReadableStream<Uint8Array>, progress?: Progress, idleMs = 32_000) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let stage: Stage | undefined;
  let size: number | undefined;
  const interrupted = () => new BuildProblem("Build interrupted. The previous preview is safe. Please retry.");
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    while (true) {
      timeout = setTimeout(() => { void reader.cancel().catch(() => {}); }, idleMs);
      const part = await reader.read();
      clearTimeout(timeout);
      pending += decoder.decode(part.value, { stream: !part.done });
      if (pending.length > 1_048_576) throw interrupted();
      const lines = pending.split("\n");
      pending = part.done ? "" : lines.pop()!;
      for (const line of lines) {
        if (!line.trim()) continue;
        let event;
        try { event = JSON.parse(line); } catch { throw interrupted(); }
        if (!event || typeof event !== "object") throw interrupted();
        if (event.status === 200) return event.result;
        if (!["accepted", "writing", "checking"].includes(event.stage)) {
          if (typeof event.result?.error === "string") throw new BuildProblem(event.result.error);
          throw interrupted();
        }
        if (stage !== event.stage || size !== event.size) {
          stage = event.stage;
          size = event.size;
          progress?.(event.stage, event.size);
          if (stage === "accepted" && typeof window !== "undefined")
            window.dispatchEvent(new Event("build-usage-change"));
        }
      }
      if (part.done) throw interrupted();
    }
  } finally {
    clearTimeout(timeout);
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
export async function requestBuild(user: string, input: BuildInput, signal: AbortSignal, progress?: Progress): Promise<BuildResult> {
  const editing = input.mode === "project" && input.previous;
  if (input.reference && input.reference.length > 700_000) {
    // Uploaded images already come from the local JPEG encoder. Re-scale unusually dense images.
    if (!input.reference.startsWith("data:image/jpeg;base64,")) throw new BuildProblem("Choose a JPEG photo.");
    const photo = new Image();
    photo.src = input.reference;
    await photo.decode();
    signal.throwIfAborted();
    const canvas = document.createElement("canvas");
    const ratio = Math.min(1, 768 / Math.max(photo.naturalWidth, photo.naturalHeight));
    canvas.width = Math.max(1, Math.round(photo.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(photo.naturalHeight * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new BuildProblem("Choose a smaller photo.");
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
    input = { ...input, reference: canvas.toDataURL("image/jpeg", 0.7) };
  }
  const response = await fetch("/api/build", {
    method: "POST", cache: "no-store", redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(editing ? 50_000 : 110_000)]),
    headers: { ...(progress && { Accept:"application/x-ndjson" }), "Content-Type": "application/json", "X-Build-Account": encodeURIComponent(user) },
    body: JSON.stringify(input),
  }).catch(error => {
    if (error instanceof TypeError && !signal.aborted) {
      throw new BuildProblem("Connection interrupted. Check your connection and retry.");
    }
    throw error;
  });
  if (editing && [504,524].includes(response.status)) throw new BuildProblem(editTimeout);
  if ([504,524].includes(response.status)) throw new BuildProblem("The build timed out. Try again with a shorter brief.");
  let result;
  if (response.body && response.headers?.get("content-type")?.includes("application/x-ndjson")) {
    result = await readBuildStream(response.body, progress);
  } else result = await response.json();
  if (!response.ok) {
    throw new BuildProblem(typeof result?.error === "string" ? result.error : "Could not finish. Try again.", response.status === 429 && result?.code === "daily_limit");
  }
  if (!result || !["reply", "site", "plan"].includes(result.kind) || typeof result.message !== "string" ||
      (result.kind === "site" && !result.files?.length)) throw new Error();
  return result;
}

export function useBuilder(user: string | null, scope: string, context: unknown[]) {
  const request = useRef<AbortController | null>(null);
  const [activity, setActivity] = useState<(BuildTiming & {
    prompt: string; mode: BuildInput["mode"]; saving?: boolean; stage?: Stage; size?: number;
  })>();
  const [interrupted, setInterrupted] = useState(false);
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
    setInterrupted(false);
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
    setInterrupted(true);
    setBuilding(false);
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
    setInterrupted(false);
    setNote(input.mode === "build" ? "Building your preview…" : "Working on your message…");
    try {
      const result = await requestBuild(user, input, controller.signal, (stage, size) => {
        if (valid()) setActivity(value => value && { ...value, stage, size });
      });
      if (!valid()) return;
      setNote(result.remaining <= 3 ? `${result.remaining} requests left today.` : "");
      if (result.files) setActivity(value => value && { ...value, saving: true });
      await apply(result, valid, timing);
      if (active() && !stale) setBuilding(false);
    } catch (error) {
      if (active() && !stale) setInterrupted(true);
      if (active()) setNote(input.mode === "project" && input.previous && error instanceof DOMException && error.name === "TimeoutError"
        ? editTimeout : error instanceof DOMException && error.name === "TimeoutError"
        ? "The request timed out. Retry or shorten your request."
        : error instanceof BuildProblem ? error.message : "Could not finish. Your draft is here. Try again.");
    } finally {
      if (active()) {
        setBuilding(false);
        if (stale) setNote("The draft changed. Send again when ready.");
        freeze();
        request.current = null;
        setPending(false);
      }
    }
  }

  return { pending, building, activity, note, send, cancel, interrupted, setNote, dismiss: () => setBuilding(false) };
}
