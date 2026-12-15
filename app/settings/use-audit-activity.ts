"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { accountChannel } from "../auth/account-events";
import { auditRequestState } from "./audit-data";
import type { AccountAudit } from "./audit-data";

type Result = {
  key: string;
  revision: number;
  activity?: AccountAudit;
  failure?: "signed-out" | "unavailable";
  forExport: boolean;
};

// Bind every result to the session and exact filters that requested it. A
// background refresh may keep the current rows only until it gets a response.
export function useAuditActivity(sessionId: string | undefined, params: string, projectFilter: string, onExpired: () => void) {
  const [result, setResult] = useState<Result>();
  const [request, setRequest] = useState({ revision: 0, exportKey: "" });
  const key = sessionId ? JSON.stringify([sessionId, params, projectFilter]) : "";
  const refresh = useCallback(() => setRequest(last => ({ revision: last.revision + 1, exportKey: "" })), []);
  const expired = useRef(onExpired);
  useEffect(() => { expired.current = onExpired; }, [onExpired]);

  useEffect(() => {
    if (!sessionId) return;
    const channel = accountChannel();
    const visible = () => { if (document.visibilityState === "visible") refresh(); };
    const storage = (event: StorageEvent) => {
      if (event.key === "usebydev.account-event" || event.key === null) refresh();
    };
    window.addEventListener("storage", storage);
    window.addEventListener("focus", visible);
    window.addEventListener("online", visible);
    window.addEventListener("pageshow", visible);
    document.addEventListener("visibilitychange", visible);
    channel?.addEventListener("message", refresh);
    const timer = window.setInterval(visible, 30_000);
    return () => {
      window.clearInterval(timer);
      channel?.removeEventListener("message", refresh);
      window.removeEventListener("storage", storage);
      window.removeEventListener("focus", visible);
      window.removeEventListener("online", visible);
      window.removeEventListener("pageshow", visible);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [sessionId, refresh]);

  useEffect(() => {
    if (!sessionId) return;
    const controller = new AbortController();
    const forExport = request.exportKey === key;
    const context = { key, revision: request.revision, forExport };
    let stopped = false;
    async function load() {
      try {
        const response = await fetch("/api/auth/workspace-audit?" + params, {
          signal: controller.signal, cache: "no-store",
          headers: { "x-workspace-session": sessionId! },
        });
        if (stopped) return;
        const state = auditRequestState(response.status);
        if (state !== "ready") {
          setResult({ ...context, failure: state });
          if (state === "signed-out") expired.current();
          return;
        }
        const activity: AccountAudit = await response.json();
        if (!Number.isFinite(Date.parse(activity.through)) || !Array.isArray(activity.records) ||
            !Array.isArray(activity.actions) || !Array.isArray(activity.groups)) throw new Error("Invalid activity");
        if (!stopped) setResult({ ...context, activity });
      } catch {
        if (!stopped) setResult({ ...context, failure: "unavailable" });
      }
    }
    const delay = !forExport && new URLSearchParams(params).get("q") ? 250 : 0;
    const start = window.setTimeout(() => { void load(); }, delay);
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    return () => {
      stopped = true;
      window.clearTimeout(start);
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [key, params, request, sessionId]);

  const current = key && result?.key === key ? result : undefined;
  const pending = !!key && current?.revision !== request.revision;
  return {
    activity: current?.activity,
    failure: current?.failure,
    pending,
    refresh,
    requestExport: () => setRequest(last => ({ revision: last.revision + 1, exportKey: key })),
    exporting: pending && request.exportKey === key,
    exportResult: !pending && current?.forExport && current.activity ? current : undefined,
  };
}
