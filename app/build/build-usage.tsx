"use client";

import { Gauge } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { notifyLowAllowance } from "./workspace-notices";
import { useProjectStorage } from "./project-scope";
import type { buildUsage } from "../api/build/limits";

type Usage = ReturnType<typeof buildUsage>;

type UsageProps = { busy: boolean; detailed?: boolean; profile?: boolean };

export function BuildUsage(props: UsageProps) {
   const { userId } = useProjectStorage();
   if (!userId) return null;
   return <AccountUsage key={userId} {...props} />;
 }

 function AccountUsage({ busy, detailed = false, profile = false }: UsageProps) {
  const { userId } = useProjectStorage();
  const [usage, setUsage] = useState<Usage>();
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const refreshUsage = useRef<(() => void) | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!userId) return;
    const account = encodeURIComponent(userId);
    let pending: AbortController | undefined;
    let timer: number;
    async function refresh() {
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      if (detailed) setRefreshing(true);
      window.clearTimeout(timer);
      try {
        const response = await fetch("/api/build", {
          headers: { "X-Build-Account": account }, cache: "no-store", redirect: "error",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
        });
        if (!response.ok) throw new Error();
        const data: Usage = await response.json();
        if (!Number.isInteger(data.remaining) || !Number.isInteger(data.limit) ||
          !Number.isInteger(data.used) || !Number.isFinite(data.resetsAt)) throw new Error();
        if (controller.signal.aborted) return;
        setUsage(data);
        if (userId && !data.platformFull) notifyLowAllowance(userId, data.remaining, data.resetsAt);
        setFailed(false);
        timer = window.setTimeout(refresh, Math.max(3000, data.resetsAt - Date.now() + 500));
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (detailed && !controller.signal.aborted) setRefreshing(false);
      }
    }
    const onFocus = () => void refresh();
    refreshUsage.current = onFocus;
    void refresh();
    window.addEventListener("focus", onFocus);
    window.addEventListener("build-usage-change", onFocus);
    return () => {
      pending?.abort();
      window.clearTimeout(timer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("build-usage-change", onFocus);
    };
  }, [userId, busy, detailed]);

  if (!userId) return null;
  const status = failed ? "Usage unavailable" : !usage ? "Checking usage…" :
    usage.platformFull ? "Shared daily limit reached" : usage.remaining + " of " + usage.limit + " AI requests left today";
  const low = usage && !failed && !usage.platformFull && usage.remaining <= 3;
  if (detailed) return <section className="appearance-card billing-ai-usage">
    <div className="billing-heading">
      <h2>Daily AI requests</h2>
      <button type="button" className="billing-link" aria-disabled={refreshing}
        onClick={()=>{ if (!refreshing) refreshUsage.current?.(); }}>
        {failed ? "Retry" : "Refresh"}
      </button>
    </div>
    <div role="status" aria-busy={refreshing}>
      <p>{status}</p>
      {usage && !failed && <p>{usage.used} of {usage.limit} requests used. Resets at {new Date(usage.resetsAt).toLocaleTimeString([], {
        hour: "2-digit", minute: "2-digit", timeZoneName: "short" })}.</p>}
    </div>
    <p>Each AI request counts towards your daily limit, including failed attempts.</p>
  </section>;
  const amount = failed ? (profile ? "Retry" : "Usage") : usage?.platformFull ? "Limit" : usage ? usage.remaining + "/" + usage.limit : "…";
  return <>
    <button data-low={!!low} type="button" className={profile ? "profile-menu-action profile-usage" : "build-balance"} aria-label={"AI usage. " + status} title={status}
      aria-haspopup="dialog" onClick={() => {
        dialog.current?.showModal();
        window.dispatchEvent(new Event("build-usage-change"));
      }}>
      {profile ? <><Gauge size={17} aria-hidden="true" />AI requests today<span>{amount}</span></> : amount}
    </button>
    <dialog ref={dialog} className="build-allowance" aria-label="AI usage">
      <h3>AI usage today</h3>
      <p role="status">{status}</p>
      {usage && !failed && <p>{usage.used} used across your projects. Resets at {new Date(usage.resetsAt).toLocaleString([], {
        hour: "numeric", minute: "2-digit", timeZoneName: "short",
      })}.</p>}
      <p>Each Ask, Plan or Build counts once when accepted. Each retry counts separately. Stopping a request after it starts still counts. Preview, undo and download use none.</p>
      <p>The shared daily limit can also pause AI requests. This counter shows your request allowance.</p>
      <button type="button" onClick={() => dialog.current?.close()}>Close</button>
    </dialog>
  </>;
}
