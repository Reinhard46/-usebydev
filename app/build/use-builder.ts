import { useLayoutEffect, useRef, useState } from "react";
import type { BuildInput, BuildResult } from "./ai";

// A new project outlives the composer that started it. The caller owns cancellation.
export class BuildProblem extends Error {}
export async function requestBuild(user: string, input: BuildInput, signal: AbortSignal): Promise<BuildResult> {
  const response = await fetch("/api/build", {
    method: "POST", cache: "no-store", redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(110_000)]),
    headers: { "Content-Type": "application/json", "X-Build-Account": encodeURIComponent(user) },
    body: JSON.stringify(input),
  });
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
  const [building, setBuilding] = useState(false);
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState("");
  const signature = JSON.stringify(context);
  const current = useRef(signature);
  useLayoutEffect(() => { current.current = signature; }, [signature]);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    setBuilding(false);
    setPending(false);
    setNote("");
    return () => {
      mounted.current = false;
      request.current?.abort();
      request.current = null;
    };
  }, [scope, user]);

  function cancel() {
    request.current?.abort();
    request.current = null;
    setPending(false);
    setNote("Stopped. Your draft is still here.");
  }

  async function send(input: BuildInput, apply: (result: BuildResult, valid: () => boolean) => void | Promise<void>) {
    if (request.current || !mounted.current || current.current !== signature) return;
    if (!user) { setNote("Sign in with a verified email to use AI Build."); return; }
    const controller = new AbortController();
    request.current = controller;
    const active = () => request.current === controller;
    const valid = () => active() && current.current === signature;
    setBuilding(input.mode === "build");
    setPending(true);
    setNote(input.mode === "build" ? "Building your preview…" : "Working on your message…");
    try {
      const result = await requestBuild(user, input, controller.signal);
      if (!valid()) return;
      setNote(result.remaining <= 3 ? `${result.remaining} requests left today.` : "");
      await apply(result, valid);
      if (valid()) setBuilding(false);
    } catch (error) {
      if (active()) setNote(error instanceof BuildProblem ? error.message : "Could not finish. Your draft is here. Try again.");
    } finally {
      if (active()) {
        if (!valid()) setNote("The draft changed. Send again when ready.");
        request.current = null;
        setPending(false);
      }
    }
  }

  return { pending, building, note, send, cancel, setNote, dismiss: () => setBuilding(false) };
}
