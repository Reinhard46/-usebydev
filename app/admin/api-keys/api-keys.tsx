"use client";

import { BookOpen, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { AdminBack } from "../admin-shell";
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { providers, type Provider, type Snapshot, type Result } from "../../connections/types";
import { Brand, details, Indicator } from "./brand";
import { GitHubMark } from "../../github/mark";
import ProviderPanel from "./provider-panel";
import "./connections.css";

async function request(account: string, body: object, signal: AbortSignal): Promise<Result> {
  const response = await fetch("/api/admin/connections",{
    method:"POST", cache:"no-store", signal, redirect:"error",
    headers:{ "Content-Type":"application/json", "X-Workspace-Account":encodeURIComponent(account) },
    body:JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok || !result?.providers) throw new RequestFailure(result?.message || "Couldn’t check the connection.", response.status);
  return result;
}
class RequestFailure extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export type Run = (action: string, data?: object) => Promise<Result | undefined>;

export default function ApiKeys({ account, twoFactor, initialProvider }: {
  account: string;
  twoFactor: boolean;
  initialProvider: Provider | null;
}) {
  const [selected,setSelected] = useState<Provider | null>(initialProvider);
  const [accessLost,setAccessLost] = useState(false);
  const [snapshot,setSnapshot] = useState<Snapshot>();
  const [error,setError] = useState("");
  const [busy,setBusy] = useState("");
  const [guide,setGuide] = useState(false);
  const [refreshError,setRefreshError] = useState("");
  const [refreshing,setRefreshing] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const reading = useRef<AbortController | null>(null);
  const page = useRef<HTMLElement>(null);
  const back = useContext(AdminBack)!;
  const last = useRef<Provider | null>(null);
  const scroll = useRef(0);
  const modelSave = useRef<"pending" | "close" | null>(null);
  const external = useRef<Snapshot | null>(null);
  // Keep the version that the editor was opened on. A poll must never silently
  // move an unfinished edit onto a different set of credentials.
  const editor = useRef<{ id: Provider; revision?: number } | null>(selected ? { id: selected } : null);

  const refresh = useCallback(async (manual = false) => {
    if (pending.current || reading.current && !manual) return;
    reading.current?.abort();
    const controller = new AbortController();
    reading.current = controller;
    if (manual) setRefreshing(true);
    try {
      const result = await request(account,{action:"status"},AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]));
      if (controller.signal.aborted) return;
      const current = editor.current;
      if (current) {
        const revision = result.providers[current.id].revision;
        current.revision ??= revision;
        if (current.revision !== revision) {
          external.current = result;
          setRefreshError("Settings changed elsewhere. Reopen this provider to see the changes.");
          return;
        }
      }
      external.current = null;
      setSnapshot(result);
      setRefreshError("");
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof RequestFailure && [401,403].includes(err.status)) {
        external.current = null;
        setSnapshot(undefined);
        setAccessLost(true);
      }
      setRefreshError(err instanceof RequestFailure ? err.message : "Status unavailable. Retry to refresh.");
    } finally {
      if (reading.current === controller) {
        reading.current = null;
        setRefreshing(false);
      }
    }
  },[account]);

  useEffect(() => {
    if (accessLost) return;
    void refresh();
    const check = () => { if (!document.hidden) void refresh(); };
    const timer = window.setInterval(check,30000);
    document.addEventListener("visibilitychange",check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange",check);
      reading.current?.abort();
      reading.current = null;
      pending.current?.abort();
    };
  },[accessLost,refresh]);

  const run: Run = async (action,data) => {
    if (!selected || !snapshot || pending.current) return;
    reading.current?.abort();
    reading.current = null;
    setRefreshing(false);
    const controller = new AbortController();
    pending.current = controller;
    setBusy(action);
    setError("");
    try {
      const result = await request(account,{action,provider:selected,revision:snapshot.providers[selected].revision,...data},
        AbortSignal.any([controller.signal,AbortSignal.timeout(40000)]));
      if (controller.signal.aborted) return;
      editor.current = { id: selected, revision: result.providers[selected].revision };
      external.current = null;
      setSnapshot(result);
      setRefreshError("");
      return result;
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(err instanceof RequestFailure ? err.message : "Couldn’t confirm the result. Check before retrying.");
      if (err instanceof RequestFailure && [401,403].includes(err.status)) {
        external.current = null;
        setSnapshot(undefined);
        setAccessLost(true);
        controller.abort();
      }
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) {
        setBusy("");
        void refresh();
      }
    }
  };

  function onModelSave(phase: "pending" | "saved" | "failed") {
    if (phase === "pending") {
      modelSave.current ??= "pending";
      return;
    }
    const leave = modelSave.current === "close";
    modelSave.current = null;
    if (leave && phase === "saved") select(null);
  }

  function select(id: Provider | null) {
    // Include the debounce interval so a quick close cannot discard a choice.
    if (!id && modelSave.current) {
      modelSave.current = "close";
      return;
    }
    if (pending.current) return;
    const url = new URL(window.location.href);
    if (id) {
      editor.current = { id, revision: snapshot?.providers[id].revision };
      last.current = id;
      scroll.current = (page.current?.closest("dialog")?.scrollTop ?? window.scrollY);
      url.searchParams.set("provider",id);
    } else {
      editor.current = null;
      if (external.current) {
        setSnapshot(external.current);
        external.current = null;
        setRefreshError("");
      }
      if (refreshError) void refresh(true);
      last.current = selected;
      url.searchParams.delete("provider");
    }
    window.history.replaceState(window.history.state,"",url);
    setError("");
    setSelected(id);
  }

  useLayoutEffect(() => {
    if (!last.current) return;
    const scroller = page.current?.closest("dialog") ?? window;
    scroller.scrollTo({top:selected ? 0 : scroll.current,behavior:"instant"});
    const target = selected ? back.current : page.current?.querySelector<HTMLButtonElement>('[data-card="'+last.current+'"]');
    target?.focus({preventScroll:true});
  },[selected]);

  if (accessLost) return <main className="ak-page">
    <h1>API Keys</h1>
    <p role="alert">Your access has changed. Sign in with a verified platform owner account to continue.</p>
    <button className="ak-btn" onClick={() => window.location.reload()}>Check access</button>
  </main>;

  return <main className="ak-page" ref={page} aria-label="API Keys" onKeyDown={event => {
    if (event.key === "Escape" && selected && !event.defaultPrevented) {
      event.preventDefault();
      event.stopPropagation();
      select(null);
    }
  }}>
    {selected ? <div className="ak-detail">
      <div className="ak-row ak-top">
        <button className="ak-btn" ref={back} onClick={() => select(null)} aria-disabled={!!busy && busy !== "model"}><ChevronLeft/>All providers</button>
        {refreshError && <button className="ak-btn" onClick={() => refresh(true)}>Retry status</button>}
      </div>
      <ProviderPanel key={selected} id={selected} state={snapshot?.providers[selected]} origin={snapshot?.baseURL}
        twoFactor={twoFactor} busy={busy} error={refreshError || error} run={run} onModelSave={onModelSave} close={() => select(null)} />
    </div> : <>
      <div className="ak-row ak-top"><h1>API Keys</h1>
        <div className="ak-row">
          <button className="ak-btn" aria-expanded={guide} aria-controls="ak-guide" onClick={() => setGuide(!guide)}><BookOpen/>Guide</button>
          <button className="ak-btn" onClick={() => refresh(true)} aria-busy={refreshing}><RefreshCw/>Refresh</button>
        </div>
      </div>
      <div id="ak-guide" className="ak-guide" hidden={!guide}>
        <p><b>Senditto</b> · Register your sender and grant domains:read and email:send. Send a test before enabling account email.</p>
        <p><b>OpenAI</b> · Allow model listing and Responses requests. Choose a model, then send a short test message.</p>
        <p><b>Stripe</b> · Use a matching pair from the same account and mode. The secret key needs balance read access.</p>
        <p>Confirm changes with your owner password. Replacing credentials clears the webhook and pauses Senditto account mail. Reconnect it with the new signing secret.</p>
      </div>
      <div className="ak-live" role="status">
        {refreshError ? <span className="ak-warning">{refreshError}</span> : <span className="ak-status" data-ok={!!snapshot}>
          {refreshing || !snapshot ? "Checking connection status…" : "Live — connection status refreshes automatically."}
        </span>}
      </div>
      <div className="ak-grid">
        {providers.map(id => {
          const state = snapshot?.providers[id];
          return <button key={id} data-card={id} className="ak-card" aria-label={details[id].name} onClick={() => select(id)}>
            <span className="ak-row ak-top"><Brand id={id}/><ChevronRight size={17}/></span>
            <strong>{details[id].name}</strong>
            <span className="ak-muted">{details[id].description}</span>
            <span className="ak-row ak-top"><Indicator state={state}/><span className="ak-mono">
              {state?.mode ? state.mode + " mode" : state?.configured ? "Configured" : state ? "Not configured" : ""}
            </span></span>
          </button>;
        })}
        <a className="ak-card" href="/admin/api-keys/github" style={{color:"inherit",textDecoration:"none"}}>
          <span className="ak-row ak-top"><GitHubMark size={26} /><ChevronRight size={17} /></span>
          <strong>GitHub</strong>
          <span className="ak-muted">Connect selected repositories and push website files.</span>
          <span>Manage GitHub</span>
        </a>
      </div>
    </>}
  </main>;
}
