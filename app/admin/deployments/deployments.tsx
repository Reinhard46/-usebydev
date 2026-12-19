"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ShieldCheck, RotateCcw, ArrowDown, ArrowUp, Check, CheckCircle2, CircleAlert, Download, Link2, Pause, Send, ChevronDown, ChevronLeft, ChevronRight, Clock3, Copy,
  ExternalLink, Globe2, Layers3, Leaf, Link2Off, RefreshCw, Rocket, Search, Triangle,
  TrendingUp, ShoppingBag, X } from "lucide-react";
import { activity, filterRows, offsetDay, statuses, targets, type Deployment, type Period } from "./model";
import { cause, healthLabel, diagnostic, downloadReport, livePath, type RetryResult } from "./actions";
import "./deployments.css";

const pageSize = 6;
const day = new Intl.DateTimeFormat("en-GB", { weekday: "short" });
const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const stamp = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });
const icons = [Layers3, Leaf, TrendingUp, Triangle, ShoppingBag, Globe2];

function Mark({ name }: { name: string }) {
  const hash = Array.from(name).reduce((n, char) => Math.imul(n, 73) + char.charCodeAt(0), 0);
  const index = [0, 2, 3, 1, 5, 4][(hash >>> 0) % icons.length];
  const Icon = icons[index];
  return <span className={"dv-mark dv-tone-" + index} aria-hidden><Icon size={19} /></span>;
}

function Badge({ status }: { status: Deployment["status"] }) {
  return <span className={"dv-badge dv-" + status.toLowerCase()}>
    {status === "Live" ? <i/> : status === "Failed" ? <X size={15} aria-hidden/> :
      status === "Previous" ? <Clock3 size={14} aria-hidden/> : <Link2Off size={14} aria-hidden/>}
    {status}
  </span>;
}

function relative(at: number | null, now: number) {
  if (at === null) return "No date";
  const mins = Math.floor((now - at) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return mins + " min ago";
  if (mins < 1440) return Math.floor(mins / 60) + " hr ago";
  return date.format(at) + (new Date(now).getFullYear() === new Date(at).getFullYear() ? "" : " " + new Date(at).getFullYear());
}

type Retry = (item: Deployment) => Promise<RetryResult>;

function ReleaseDetails({ item, close, ownerURL, retry, pending, result, reviewLatest, checking, latest, refreshFailed }: {
  item: Deployment; close: () => void; ownerURL?: string;
  retry: () => void; pending: boolean; result: string;
  reviewLatest: () => void; checking: boolean; latest?: Deployment; refreshFailed: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [copy, setCopy] = useState("");
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  async function copyText(text: string, success: string) {
    try { await navigator.clipboard.writeText(text); setCopy(success); }
    catch { setCopy("Clipboard unavailable. Select the text to copy it."); }
  }
  const draft = item.retry;
  const restore = item.restore;
  const same = draft && "v" + draft.version === item.version;
  const retryLabel = checking ? "Checking latest release…" : refreshFailed ? "Check again" :
    latest?.retry ? "Review v" + latest.retry.version : "Back to history";
  const path = livePath(item);
  const note = item.health?.status === "unhealthy" ?
    "Three or more checks failed. The site may be unavailable. We’ll keep checking and clear this alert when it recovers."
    : item.health?.status === "checking" ? "A check failed. We’re checking again before raising an alert."
    : item.recovered ? "A later publication succeeded. No further action is needed."
    : item.status === "Failed" ? item.issue === "conflict"
      ? "The submitted version did not match the latest saved version."
      : "The publish attempt failed. The last successful release was left in place."
    : item.status === "Previous" ? "A newer publication has replaced this release."
    : item.status === "Offline" ? "This release was published successfully and is no longer live."
    : item.at === null ? "This site is live. Its original deployment date is unavailable."
    : "This version is currently live.";
  return <dialog className="dv-dialog" ref={dialog} aria-labelledby="dv-title"
    onCancel={event => { event.preventDefault(); close(); }} onClick={event => {
      if (event.target === event.currentTarget && event.clientX < event.currentTarget.getBoundingClientRect().left) close();
    }}>
    <div className="dv-dialog-head"><strong>Deployment details</strong>
      <button aria-label="Close deployment details" onClick={close}><X size={19}/></button></div>
    <div className="dv-dialog-body">
      <Mark name={item.project}/><h2 id="dv-title">{item.project}</h2><Badge status={item.status}/>
      <p>{note}</p>
      {item.health && <div className="dv-health-detail">
        <strong><ShieldCheck size={17} aria-hidden/> {healthLabel(item)}</strong>
        <small>{item.health.checked ? "Checked " + stamp.format(item.health.checked) : "Waiting for the first check"}</small>
        <small>{item.health.failures ? item.health.failures + " consecutive failed checks" :
          "Public page checks run every five minutes."}</small>
        {item.restored && <small>{item.restored === "rollback" ? "Automatically rolled back to a verified release." :
          "Restored from a verified release."}</small>}
        {!!item.retries && <small>{item.retries === 1 ? "Published after one automatic retry." :
          "Published after " + item.retries + " automatic retries."}</small>}
      </div>}
      {!ownerURL && restore && <div className="dv-retry-box">
        <strong>Restore a verified version</strong>
        <p>This replaces the public site with <b>{restore.name} v{restore.version}</b>. Your latest draft stays unchanged.</p>
        {result && <p role="status">{result}</p>}
        <button className="dv-primary" onClick={result ? reviewLatest : retry} disabled={pending || checking}>
          <RotateCcw size={16} aria-hidden/>
          {pending ? "Restoring…" : result ? retryLabel :
            "Restore v" + restore.version}
        </button>
      </div>}
      {!ownerURL && draft && item.attention && <div className="dv-retry-box">
        <strong>{same ? "Retry this release" : "Review the newer version"}</strong>
        <p>This publishes <b>{draft.name} v{draft.version}</b> to the public Studio site. It replaces the current live version.</p>
        {result && <p role="status">{!checking && !refreshFailed && latest?.recovered ?
          "A later publication succeeded. No further action is needed." : result}</p>}
        <button className="dv-primary" onClick={result ? reviewLatest : retry} disabled={pending || checking}>
          {result || same ? <RefreshCw size={16}/> : <Send size={16}/>}
          {pending ? "Publishing…" : result ? retryLabel : (same ? "Retry v" : "Publish v") + draft.version}
        </button>
      </div>}
      {item.attention && !draft && item.status === "Failed" && <p>{item.target === "Studio"
        ? "Check the latest version in the owning Studio account before publishing."
        : "Reopen the source project to publish again. The deployment history has no saved copy of the failed upload."}</p>}
      <dl>
        <div><dt>Target</dt><dd>{item.target}</dd></div>
        <div><dt>Version</dt><dd><code>{item.version}</code></dd></div>
        <div><dt>{item.status === "Failed" ? "Attempted" : "Deployed"}</dt><dd>{item.at === null ? "Not recorded" : stamp.format(item.at)}</dd></div>
        <div><dt>Release ID</dt><dd className="dv-ref"><code>{item.id}</code>
          <button onClick={() => copyText(item.id, "Copied")} aria-label="Copy release ID">{copy === "Copied" ? <Check size={16}/> : <Copy size={16}/>}</button>
        </dd></div>
      </dl>
      <div className="dv-copy" role="status">{copy}</div>
      {path && <a className="dv-open" href={ownerURL ? new URL(path, ownerURL).href : path} rel="noopener noreferrer" target="_blank">Open live site <ExternalLink size={16}/></a>}
      <button className="dv-button dv-report" onClick={() => copyText(diagnostic(item), "Report copied")}>
        <Copy size={15}/>Copy report
      </button>
      {ownerURL && <a className="dv-open" href={ownerURL}>Open owner dashboard <ChevronRight size={16}/></a>}
    </div>
  </dialog>;
}

type Props = {
  load: (signal: AbortSignal) => Promise<Deployment[] | null>;
  retry?: Retry;
  expire?: () => void;
  visible?: boolean;
  ownerURL?: string;
};

function Attention({ items, loading, error, showAll, review, showing, signIn, readOnly }: {
  items: Deployment[]; loading: boolean; error: boolean; signIn: boolean; readOnly: boolean; showAll: () => void;
  review: (item: Deployment, trigger: HTMLButtonElement) => void; showing: boolean;
}) {
  return <section className="dv-attention" aria-label="Needs attention">
    <div className="dv-card-head">
      <h2><CircleAlert size={18} aria-hidden/>Needs attention <span>{loading ? "—" : items.length}</span></h2>
      {(!!items.length || showing) && <button onClick={showAll} aria-pressed={showing}>
        {showing ? "View history" : "View all"} <ChevronRight size={14}/></button>}
    </div>
    {!items.length ? <div className="dv-clear-state">{!loading && !error && <CheckCircle2 size={22}/>}
      {signIn ? "Owner sign-in required" : error ? "Couldn’t verify the latest releases." : loading ? "Checking releases…" : "No outstanding failures"}</div> :
      items.slice(0, 2).map(item => <div className="dv-incident" key={item.id}>
        <Mark name={item.project}/>
        <div><strong>{item.project}</strong>
          <span>{cause(item)}{item.attention! > 1 ? " · " + item.attention + " attempts" : " · " + item.version}</span>
        </div>
        <button onClick={event => review(item, event.currentTarget)} aria-haspopup="dialog">
          {!readOnly && item.retry && "v" + item.retry.version === item.version ? <><RefreshCw size={13}/>Retry</> : <>Review<ChevronRight size={14}/></>}
        </button>
      </div>)}
  </section>;
}

export default function Deployments({ load, retry, expire, visible = true, ownerURL }: Props) {
  const [items, setItems] = useState<Deployment[] | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  const [now, setNow] = useState(0);
  const [period, setPeriod] = useState<Period>("7");
  const [target, setTarget] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [bucket, setBucket] = useState<number | null>(null);
  const [newest, setNewest] = useState(true);
  const [page, setPage] = useState(0);
  // Keep the reviewed revision fixed even if an earlier refresh finishes.
  const [selected, setSelected] = useState<Deployment | null>(null);
  const reviewing = useRef<Deployment | null>(null);
  const [auto, setAuto] = useState(true);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [retryError, setRetryError] = useState("");
  const trigger = useRef<HTMLButtonElement | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const active = useRef<AbortController | null>(null);
  const periodChosen = useRef(false);
  const publishing = useRef(false);
  const previousFilters = useRef<{ query: string; target: string; status: string; bucket: number | null; page: number } | null>(null);
  const [preferencesReady, setPreferencesReady] = useState(false);
  const mounted = useRef(false);
  const updated = useRef(0);
  const feedback = useRef(0);
  const pref = ownerURL ? "deployment-directory" : "deployment-view";
  const [signIn, setSignIn] = useState(false);
  const [concealed, setConcealed] = useState(false);
  const revalidate = useRef(false);

  function message(text: string) {
    clearTimeout(feedback.current);
    setNotice(text);
    feedback.current = window.setTimeout(() => setNotice(""), 3600);
  }

  const refresh = useCallback(async (quiet = false) => {
    if (publishing.current || (quiet && (active.current || document.hidden))) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 12000);
    if (!quiet) setBusy(true);
    try {
      const data = await load(controller.signal);
      if (active.current !== controller) return;
      if (controller.signal.aborted) throw new Error();
      if (!data) {
        reviewing.current = null;
        setSelected(null);
        setItems(null);
        setNotice("");
        setSignIn(true);
        setError(false);
        expire?.();
        return;
      }
      setSignIn(false);
      const time = Date.now();
      if (!periodChosen.current) {
        if (data.length && !data.some(item => item.at !== null && item.at >= offsetDay(time, -6))) setPeriod("all");
        periodChosen.current = true;
      }
      updated.current = time;
      setNow(time);
      setItems(data);
      setError(false);
    } catch {
      if (active.current === controller) {
        if (revalidate.current) {
          setSelected(null);
          reviewing.current = null;
          setItems(null);
          setNotice("");
          setSignIn(false);
        }
        setError(true);
      }
    } finally {
      window.clearTimeout(timer);
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
        if (!document.hidden) {
          revalidate.current = false;
          setConcealed(false);
        }
      }
    }
  }, [load, expire]);

  useEffect(() => {
    mounted.current = true;
    try {
      const saved = sessionStorage.getItem(pref + ":period");
      if (saved === "7" || saved === "30" || saved === "all") {
        periodChosen.current = true;
        setPeriod(saved);
      }
      setAuto(sessionStorage.getItem(pref + ":auto") !== "off");
      const savedTarget = sessionStorage.getItem(pref + ":target");
      const savedStatus = sessionStorage.getItem(pref + ":status");
      if (savedTarget && targets.some(t => t === savedTarget)) setTarget(savedTarget);
      if (savedStatus && (savedStatus === "attention" || savedStatus === "monitored" || statuses.some(s => s === savedStatus))) setStatus(savedStatus);
      setNewest(sessionStorage.getItem(pref + ":order") !== "oldest");
    } catch { /* Browsing without storage still works. */ }
    setPreferencesReady(true);
    void refresh();
    const tick = window.setInterval(() => setNow(Date.now()), 60000);
    return () => {
      mounted.current = false;
      clearInterval(tick); clearTimeout(feedback.current);
      active.current?.abort(); active.current = null;
    };
  }, [refresh, pref]);

  // The read-only directory is a separate origin. Verify access again before showing a returning tab.
  useEffect(() => {
    if (!ownerURL) return;
    function hide() {
      revalidate.current = true;
      setConcealed(true);
    }
    function resume() {
      if (document.hidden) hide();
      else if (revalidate.current) void refresh();
    }
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [refresh, ownerURL]);

  useEffect(() => {
    if (!preferencesReady) return;
    // Only store fixed-choice controls. Search terms and release data stay in memory.
    try {
      sessionStorage.setItem(pref + ":target", target);
      sessionStorage.setItem(pref + ":status", status);
      sessionStorage.setItem(pref + ":order", newest ? "newest" : "oldest");
    } catch { /* Preferences are optional. */ }
  }, [pref, preferencesReady, target, status, newest]);

  useEffect(() => {
    if (!auto || !visible || selected || pending) return;
    const check = () => { if (Date.now() - updated.current >= 30000) void refresh(true); };
    if (updated.current) check();
    const timer = window.setInterval(() => void refresh(true), 30000);
    document.addEventListener("visibilitychange",check);
    window.addEventListener("focus",check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange",check);
      window.removeEventListener("focus",check);
    };
  }, [auto, visible, refresh, selected, pending]);

  const report = useMemo(() => activity(items ?? [], period, now), [items, period, now]);
  const range = report.buckets.find(b => b.from === bucket);
  // Operational alerts stay visible even if the original deployment is outside the chart range.
  const attention = useMemo(() => items?.filter(row => row.attention) ?? [], [items]);
  const monitored = useMemo(() => items?.filter(row => row.health) ?? [], [items]);
  const healthy = monitored.filter(row => row.health?.status === "healthy").length;
  const unhealthy = monitored.filter(row => row.health?.status === "unhealthy").length;
  const checking = monitored.length - healthy - unhealthy;
  const globalView = status === "attention" || status === "monitored";
  const rows = useMemo(() => {
    let list = status === "attention" ? attention : status === "monitored" ? monitored : report.included;
    if (range) list = list.filter(item => item.at !== null && item.at >= range.from && item.at < range.until);
    return filterRows(list, query, target, globalView ? "" : status, newest);
  }, [report, range, query, target, status, newest, attention, globalView, monitored]);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages - 1);
  const start = current * pageSize;
  const latest = selected?.retry && retryError ? items?.find(item =>
    item.retry?.site === selected.retry?.site || item.id === selected.id) : undefined;
  const max = Math.max(1, ...report.buckets.map(b => b.success + b.failed));
  const total = report.included.length;
  const filtered = !!(query || target || status || range);

  function choose(value: Period) {
    periodChosen.current = true;
    if (previousFilters.current) { previousFilters.current.bucket = null; previousFilters.current.page = 0; }
    setPeriod(value); setBucket(null); setPage(0);
    try { sessionStorage.setItem(pref + ":period",value); } catch { /* Optional preference */ }
  }
  function toggleAuto() {
    setAuto(!auto);
    try { sessionStorage.setItem(pref + ":auto",auto ? "off" : "on"); } catch { /* Optional preference */ }
    if (!auto) void refresh();
  }
  function reset(next = "") {
    setQuery(""); setStatus(next); setTarget(""); setBucket(null); setPage(0);
    if (!next) { previousFilters.current = null; search.current?.focus({ preventScroll: true }); }
  }
  function focusOn(next: "attention" | "monitored") {
    if (status !== next) {
      previousFilters.current = { query, target, status, bucket, page };
      reset(next);
    } else {
      const saved = previousFilters.current;
      previousFilters.current = null;
      setQuery(saved?.query ?? ""); setTarget(saved?.target ?? ""); setStatus(saved?.status ?? "");
      setBucket(saved?.bucket ?? null); setPage(saved?.page ?? 0);
    }
  }
  function reviewLatest() {
    if (error) { void refresh(); return; }
    if (!latest?.retry) { close(); return; }
    reviewing.current = latest;
    setSelected(latest);
    setRetryError("");
  }
  function review(item: Deployment, button: HTMLButtonElement) {
    trigger.current = button;
    setRetryError("");
    reviewing.current = item;
    setSelected(item);
  }
  function close() {
    reviewing.current = null;
    setSelected(null);
    requestAnimationFrame(() => (trigger.current?.isConnected ? trigger.current : search.current)?.focus({ preventScroll: true }));
  }
  async function publish() {
    const release = selected?.retry ?? selected?.restore;
    if (ownerURL || !retry || !selected || !release || publishing.current || retryError) return;
    publishing.current = true;
    setPending(true);
    active.current?.abort();
    active.current = null;
    setBusy(false);
    let result: RetryResult;
    try { result = await retry(selected); }
    catch { result = "failed"; }
    finally { publishing.current = false; }
    if (!mounted.current) return;
    setPending(false);
    if (result === "denied") return expire?.();
    if (result === "published") {
      if (reviewing.current === selected) close();
      message((selected.restore ? "Restored " : "Published ") +
        release.name + " v" + release.version);
    } else {
      const text = selected.restore ?
        result === "changed" ? "The live release changed. Review the latest details before restoring." :
          "Couldn’t confirm restoration. Check the live release before trying again." :
        result === "changed" ? "This release changed. Check the latest version before publishing." :
        "Couldn’t confirm publication. Check the latest result before trying again.";
      if (reviewing.current === selected) setRetryError(text);
      else message(text);
    }
    await refresh();
  }
  async function copy(item: Deployment) {
    const path = livePath(item);
    try {
      await navigator.clipboard.writeText(path ? new URL(path, ownerURL || window.location.origin).href : diagnostic(item));
      message(path ? "Live link copied" : "Deployment report copied");
    } catch { message("Clipboard unavailable. Open the deployment to view details."); }
  }

  return <section className="dv" aria-label="Deployments" style={concealed ? { visibility: "hidden" } : undefined}>
    <div className="dv-title">
      <h1>Deployments</h1>
      <div className="dv-actions">
        {ownerURL && signIn ?
          <a className="dv-directory-link dv-owner" href={ownerURL}>Owner sign-in</a> :
        <button className="dv-auto" aria-label="Automatic refresh" aria-pressed={auto} data-error={error}
          title={auto ? "Pause automatic refresh" : "Resume automatic refresh"} onClick={toggleAuto}>
          {auto ? <i/> : <Pause size={14}/>} {auto ? error ? "Retrying" : "Auto · 30s" : "Paused"}
        </button>}
        <label className="dv-select"><select aria-label="Deployment period" value={period} onChange={e => choose(e.target.value as Period)}>
          <option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="all">All time</option>
        </select><ChevronDown size={15} aria-hidden/></label>
        <button className="dv-button dv-refresh" onClick={() => void refresh()} aria-label="Refresh deployments" title="Refresh deployments">
          <RefreshCw className={busy ? "dv-spin" : ""} size={16} aria-hidden/>
        </button>
        <button className="dv-button dv-export" disabled={!rows.length} onClick={() => {
          downloadReport(rows); message("Exported " + rows.length + (rows.length === 1 ? " deployment" : " deployments"));
        }}><Download size={16} aria-hidden/>Export CSV</button>
      </div>
    </div>
    <div className="dv-overview">
      <div className="dv-summary">
        <div className="dv-card-head"><h2>Deployment activity</h2>
          {total > 0 && <span className="dv-ratio">{((total - report.failed) / total * 100).toFixed(1)}% success</span>}
        </div>
        <div className="dv-metrics">
          <dl className="dv-stats">
            <div><dt>Total</dt><dd>{items ? total.toLocaleString() : "—"}</dd></div>
            <div><dt>Successful</dt><dd>{items ? (total - report.failed).toLocaleString() : "—"}</dd></div>
            <div><dt>Failed</dt><dd>{items ? report.failed.toLocaleString() : "—"}</dd></div>
          </dl>
      <div className="dv-chart" role="group" aria-label="Deployment activity. Select a bar to filter deployments.">
        {report.buckets.map((bar,i) => {
          const count = bar.success + bar.failed;
          const label = report.width === 1 ? day.format(bar.from) : date.format(bar.from);
          const name = date.format(bar.from) + (report.width === 1 ? "" : " – " + date.format(bar.until - 1));
          const tip = !items ? signIn || error ? "Activity unavailable" : "Loading activity" : name + " · " + bar.success + " successful, " + bar.failed + " failed";
          return <button key={i} aria-label={tip} aria-pressed={bar.from === bucket} disabled={!count} title={tip}
            onClick={() => { setBucket(bucket === bar.from ? null : bar.from); setPage(0); }}>
            <span className="dv-track"><span className="dv-stack" style={{height: count ? Math.max(5, count / max * 100) + "%" : 0}}>
              {bar.failed > 0 && <i style={{flex: bar.failed}}/>}{bar.success > 0 && <b style={{flex: bar.success}}/>}
            </span></span><span>{items ? label : "—"}</span>
          </button>;
        })}
      </div>
    </div>
      </div>
      <Attention items={attention} signIn={signIn} readOnly={!!ownerURL} loading={!items} review={review} showing={status === "attention"}
        showAll={() => focusOn("attention")} error={error}/>
    </div>
    <section className="dv-health-summary" aria-label="Site health">
      <div className="dv-health-name"><ShieldCheck size={18} aria-hidden/>Site health</div>
      <div className="dv-health-counts" role="status" aria-atomic="true">
        {!items ? signIn ? "Sign in to view checks" : error ? "Checks unavailable" : "Loading checks…" :
          !monitored.length ? "Monitoring starts after publishing" :
          <>
            <span><i/>{healthy} healthy</span>
            {!!checking && <span className="dv-checking"><i/>{checking} checking</span>}
            {!!unhealthy && <span className="dv-problem"><i/>{unhealthy} failing</span>}
            {!checking && !unhealthy && <span>Every 5 min</span>}
          </>}
      </div>
      <button onClick={() => focusOn("monitored")} aria-pressed={status === "monitored"}
        disabled={!monitored.length && status !== "monitored"}>
        {status === "monitored" ? "Back" : "View checks"}<ChevronRight size={14} aria-hidden/>
      </button>
    </section>
    <div className="dv-panel">
      <div className="dv-tools">
        <label className="dv-search"><Search size={18} aria-hidden/>
          <input value={query} type="search" ref={search} onChange={e => {setQuery(e.target.value); setPage(0);}}
            placeholder="Search deployments" aria-label="Search deployments"/>
        </label>
        <div className="dv-filters">
          <label className="dv-select">
            <select value={target} aria-label="Filter by target" onChange={e => {setTarget(e.target.value); setPage(0);}}>
              <option value="">All targets</option>
              {targets.map(value => <option key={value}>{value}</option>)}
            </select><ChevronDown size={15} aria-hidden/>
          </label>
          <label className="dv-select">
            <select value={status} aria-label="Filter by status" onChange={e => {previousFilters.current = null; setStatus(e.target.value); setPage(0);}}>
              <option value="">All statuses</option><option value="attention">Needs attention</option><option value="monitored">Site health</option>
              {statuses.map(value => <option key={value}>{value}</option>)}
            </select><ChevronDown size={15} aria-hidden/>
          </label>
        </div>
      </div>
      <div className="dv-grid dv-labels">
        <span>Project</span><span>Target</span><span>Status</span><span>Version</span>
        <button onClick={() => { setNewest(value => !value); setPage(0); }} aria-label={newest ? "Newest first" : "Oldest first"}>
          Deployed {newest ? <ArrowDown size={15}/> : <ArrowUp size={15}/>}
        </button>
        <span className="dv-action-label">Actions</span>
      </div>
      <div className="dv-rows" aria-busy={busy}>
        {rows.slice(start,start+pageSize).map(item => {
          const path = livePath(item);
          const action = path ? "Copy live link" : "Copy report";
          return <div className="dv-line" key={item.id}>
            <button className="dv-grid dv-row" aria-haspopup="dialog" onClick={event => review(item,event.currentTarget)}>
              <span className="dv-project"><Mark name={item.project}/>
                <span><strong>{item.project}</strong>{item.status === "Failed" && <small>{cause(item)}</small>}
                  {item.health && <small className={"dv-health-" + item.health.status}>{healthLabel(item)}
                    {item.restored === "rollback" ? " · Auto rollback" : item.restored ? " · Restored" :
                      item.retries ? " · Retried" : ""}</small>}</span>
              </span>
              <span className="dv-target">{item.target}</span>
              <Badge status={item.status}/><code>{item.version}</code>
              <span className="dv-when" title={item.at ? stamp.format(item.at) : undefined}>{relative(item.at,now)}</span>
              <ChevronRight size={16} className="dv-right" aria-hidden/>
            </button>
            <div className="dv-inline">
              <button onClick={() => void copy(item)} title={action} aria-label={action + " for " + item.project}>
                {path ? <Link2 size={16}/> : <Copy size={15}/>}
              </button>
              {path && <a aria-label={"Open live site for " + item.project} title="Open live site" href={ownerURL ? new URL(path, ownerURL).href : path} target="_blank" rel="noopener noreferrer"><ExternalLink size={15}/></a>}
              {!path && <button title={!ownerURL && item.retry ? "Review retry" : "View details"} aria-label={"Review " + item.project}
                onClick={event => review(item,event.currentTarget)} aria-haspopup="dialog">
                {!ownerURL && item.retry ? <RefreshCw size={15}/> : <ChevronRight size={17}/>}
              </button>}
            </div>
          </div>;
        })}
        {!rows.length && <div className="dv-empty">
          <Rocket size={29} aria-hidden/>
          <strong>{!items ? signIn ? "Sign in to see your deployments" : error ? "Deployments unavailable" : "Loading deployments…" :
            filtered ? "No matching deployments" : items.length ? "No releases in this period" : "No deployments yet"}</strong>
          {!items ? ownerURL && (signIn || error) && <a className="dv-directory-link" href={ownerURL}>
            Open owner dashboard <ChevronRight size={15} aria-hidden/>
          </a> : filtered ? <button onClick={() => reset()}>Clear filters</button> : items?.length ?
            <button onClick={() => choose("all")}>Show all time</button> : items ?
            <p>Published websites and Studio releases will appear here.</p> : null}
        </div>}
      </div>
      <footer>
        <span aria-live="polite">{globalView && !range ? "All dates · " : ""}{items ? (rows.length ? start+1 + "–" + Math.min(start+pageSize,rows.length) + " of " : "") +
          rows.length + (rows.length === 1 ? " deployment" : " deployments") : "—"}</span>
        {filtered && rows.length > 0 && <button className="dv-clear" onClick={() => reset()}>{range ? date.format(range.from) + " · " : ""}Clear filters</button>}
        <div className="dv-pages">
          <button aria-label="Previous page" disabled={current===0} onClick={()=>setPage(current-1)}><ChevronLeft size={16}/></button>
          <span>{rows.length ? (current+1) + " / " + pages : "—"}</span>
          <button aria-label="Next page" disabled={current+1>=pages} onClick={()=>setPage(current+1)}><ChevronRight size={16}/></button>
        </div>
      </footer>
    </div>
    <div className="dv-note" role="status">
      {error ? <><span>Couldn’t refresh deployments.{items ? " Showing the last results." : ""}</span><button onClick={() => void refresh()}>Retry</button></>
        : busy ? "Refreshing deployments…" : ownerURL && items ? <a className="dv-directory-link" href={ownerURL}>
            Read-only view · Open owner dashboard
          </a> :
          report.undated > 0 ? period === "all" ? "Earlier sites with no recorded date are excluded from the chart." :
            <button onClick={() => choose("all")}>Show all time to include earlier sites without dates</button> : ""}
    </div>
    <div className="dv-toast" role="status" aria-atomic="true">{notice}</div>
    {visible && !concealed && selected && <ReleaseDetails key={selected.id} item={selected} close={close} ownerURL={ownerURL}
      retry={() => void publish()} pending={pending} result={retryError} latest={latest}
      reviewLatest={reviewLatest} checking={!!retryError && busy} refreshFailed={error}/>}
  </section>;
}
