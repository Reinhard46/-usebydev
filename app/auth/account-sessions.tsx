"use client";

import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, Globe2, Monitor, RefreshCw, Smartphone, Tablet } from "lucide-react";
import { workspaceDateFormatter } from "../settings/workspace-region";
import { useAccountSession } from "./client";
import type { AccountSession } from "./client";
import type { SessionDevice, SessionHistoryEntry, SessionOverview } from "./session-history";
import { accountChannel, notifyAccountTabs } from "./account-events";
import { useAccountAction } from "./use-account-action";
import "./auth.css";
import "./account-sessions.css";

function describeDevice(agent = "") {
  const tablet = /iPad|Tablet|Android(?!.*Mobile)/.test(agent);
  const mobile = !tablet && /Mobile|Android|iPhone/.test(agent);
  const platform = /iPhone|iPad/.test(agent) ? "iOS" : /Android/.test(agent) ? "Android" : /Windows/.test(agent) ? "Windows"
    : /Macintosh/.test(agent) ? "macOS" : /Linux/.test(agent) ? "Linux" : "";
  const browser = /Edg(?:A|iOS)?\//.test(agent) ? "Edge" : /(?:Firefox|FxiOS)\//.test(agent) ? "Firefox"
    : /(?:Chrome|CriOS)\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : "Browser";
  return {
    name: platform ? `${browser} on ${platform}` : browser,
    kind: tablet ? "Tablet" : mobile ? "Mobile" : "Desktop",
    Icon: tablet ? Tablet : mobile ? Smartphone : Monitor,
  };
}

const historyLabels = { signed_out: "Signed out", revoked: "Revoked", expired: "Expired", ended: "Ended" };

function deviceLabel(device: SessionDevice, index: number) {
  const { name } = describeDevice(device.userAgent ?? "");
  return `${name}, session ${index + 1}`;
}

function DeviceCard({ device, current, history, children, sequence }: {
  sequence?: number;
  device: SessionDevice;
  current?: boolean;
  history?: SessionHistoryEntry;
  children?: ReactNode;
}) {
  const { name, kind, Icon } = describeDevice(device.userAgent ?? "");
  const dates = workspaceDateFormatter({ dateStyle: "medium", timeStyle: "short" });
  const fields = [
    ["Signed in", device.createdAt],
    ["Last refreshed", device.updatedAt],
    ["Expires", device.expiresAt],
    [history ? historyLabels[history.status] : "Ended", history?.endedAt],
  ];
  return <li className="session-device" data-current={current || undefined}>
    <span className="session-device-icon"><Icon size={22} aria-hidden="true" /></span>
    <div className="session-device-info">
      <div className="session-device-title"><strong>{current ? "This device" : name}</strong>{sequence && <span>Session {sequence}</span>}<span className="session-device-kind">{kind}</span></div>
      {(current || device.ipAddress) && <p>{current ? name : ""}{current && device.ipAddress ? " · " : ""}{device.ipAddress}</p>}
      <div className="session-device-dates">
        {fields.map(([label, value]) => value && <span key={label}>{label} <time dateTime={value}>{dates.format(new Date(value))}</time></span>)}
      </div>
    </div>
    {current ? <span className="account-badge account-badge-current">Current</span>
      : history ? <span className="account-badge" data-status={history.status}>{historyLabels[history.status]}</span>
      : children}
  </li>;
}

function signInTime(device: SessionDevice) {
  return workspaceDateFormatter({ dateStyle: "medium", timeStyle: "medium" }).format(new Date(device.createdAt));
}

type Confirmation = { device: SessionDevice; label: string } | "others" | "history";

export function AccountSessions({ current, fullPage = false }: { current: AccountSession["session"]; fullPage?: boolean }) {
  const [overview, setOverview] = useState<SessionOverview>();
  const [loading, setLoading] = useState(true);
  const [checkedOthers, setCheckedOthers] = useState(false);
  const [loadError, setLoadError] = useState<"sign-in" | "retry">();
  const [confirm, setConfirm] = useState<Confirmation>();
  const cancelButton = useRef<HTMLButtonElement>(null);
  const confirmationTrigger = useRef<HTMLButtonElement>(null);
  const refreshButton = useRef<HTMLButtonElement>(null);
  const action = useAccountAction();

  const request = useRef<AbortController | null>(null);
  const [lastChecked, setLastChecked] = useState<Date>();
  const [incomplete, setIncomplete] = useState("");
  const endSession = useCallback(() => {
    confirmationTrigger.current = null;
    setConfirm(undefined);
    setOverview(undefined);
    setLastChecked(undefined);
    setLoadError("sign-in");
  }, []);

  const refresh = useCallback(async (offset = 0, completed = "", background = false) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    if (!background) setLoading(true);
    setCheckedOthers(false);
    try {
      const query = offset ? `?offset=${offset}` : "";
      const response = await fetch("/api/auth/workspace-session-overview" + query, { signal, cache: "no-store" });
      if (signal.aborted) return;
      if (response.status === 401) return endSession();
      if (!response.ok) throw new Error();
      const latest = await response.json() as SessionOverview;
      if (signal.aborted) return;
      if (latest.currentId !== current.id) return endSession();
      setOverview(previous => {
        if (!previous) return latest;
        if (offset && previous.nextOffset === offset) {
          const seen = new Set(previous.history.map(entry => entry.id));
          return { ...latest, history: [...previous.history, ...latest.history.filter(entry => !seen.has(entry.id))] };
        }
        // Keep expanded pages on focus if neither the first page nor totals changed.
        if (!offset && previous.history.length > latest.history.length &&
            latest.history.every((entry, i) => previous.history[i]?.id === entry.id) &&
            JSON.stringify(previous.historyCounts) === JSON.stringify(latest.historyCounts)) {
          return { ...latest, history: previous.history, nextOffset: previous.nextOffset };
        }
        return latest;
      });
      setLastChecked(new Date());
      setLoadError(undefined);
      setIncomplete("");
      return latest;
    } catch {
      if (!signal.aborted) {
        setLoadError("retry");
        setIncomplete(completed);
      }
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [current.id, endSession]);

  const sync = useEffectEvent((periodic = false) => {
    if (action.busy || loadError === "sign-in" || (periodic && (loading || !!confirm || !!loadError))) return;
    if (!confirm) action.clearFeedback();
    void refresh(0, "", periodic);
  });

  useEffect(() => {
    void refresh();
    let timer: ReturnType<typeof setTimeout>;
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(() => sync(), 120);
    }
    function visible() { if (!document.hidden) schedule(); }
    // A remote sign-out cannot broadcast here. Recheck an idle, visible list
    // even when the browser never sends a focus event.
    const interval = setInterval(() => { if (!document.hidden) sync(true); }, 30_000);
    function restore(event: PageTransitionEvent) { if (event.persisted) visible(); }
    function onChange(kind: string) {
      if (kind === "sessions" || kind === "identity" || kind === "security") schedule();
    }
    function message(event: MessageEvent) { onChange(event.data); }
    function storage(event: StorageEvent) {
      if (event.key === "usebydev.account-event") onChange(event.newValue?.split(":")[0] ?? "");
    }
    const channel = accountChannel();
    channel?.addEventListener("message", message);
    window.addEventListener("storage", storage);
    window.addEventListener("focus", visible);
    window.addEventListener("pageshow", restore);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      request.current?.abort();
      channel?.removeEventListener("message", message);
      window.removeEventListener("storage", storage);
      window.removeEventListener("focus", visible);
      window.removeEventListener("pageshow", restore);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [refresh]);

  useLayoutEffect(() => {
    if (confirm) cancelButton.current?.focus();
    else {
      confirmationTrigger.current?.focus({ preventScroll: true });
      confirmationTrigger.current = null;
    }
  }, [confirm]);

  function askForConfirmation(target: Confirmation, button: HTMLButtonElement) {
    confirmationTrigger.current = button;
    action.clearFeedback();
    setConfirm(target);
  }

  async function checkOtherDevices(button: HTMLButtonElement) {
    action.clearFeedback();
    const latest = await refresh();
    if (!latest) return;
    if (latest.devices.some(({ id }) => id !== current.id)) {
      askForConfirmation("others", button);
    } else {
      setCheckedOthers(true);
      requestAnimationFrame(() => button.focus({ preventScroll: true }));
    }
  }

  function applyConfirmation() {
    if (!confirm || action.busy || loading) return;
    request.current?.abort();
    void action.run(async () => {
      const target = confirm === "history" ? "history/clear" : confirm === "others" ? "revoke-others"
        : `${encodeURIComponent(confirm.device.id)}/revoke`;
      let result: { status: boolean; unchanged?: boolean };
      try {
        const response = await fetch(`/api/auth/workspace-sessions/${target}`, {
          method: "POST", headers: { "x-workspace-session": current.id },
        });
        if (response.status === 401) return endSession();
        if (!response.ok) throw new Error();
        result = await response.json();
        if (!result.status) throw new Error();
      } catch {
        throw new Error(confirm === "history" ? "History could not be cleared. Try again." :
          "The session could not be signed out. Try again.");
      }
      const message = confirm === "history" ? "Session history cleared."
        : confirm === "others" ? (result.unchanged ? "No other sessions are active." : "Other sessions signed out.")
        : result.unchanged ? "Session already ended." : "Session signed out.";
      confirmationTrigger.current = null;
      setConfirm(undefined);
      setOverview(undefined);
      if (!result.unchanged) notifyAccountTabs("sessions");
      const updated = await refresh(0, message);
      if (updated) action.setNotice(message);
      requestAnimationFrame(() => refreshButton.current?.focus());
    });
  }

  const devices = overview?.devices ?? [];
  const history = overview?.history ?? [];
  const totals = overview?.historyCounts;
  const currentDevice = devices.find(({ id }) => id === current.id) ?? {
    id: current.id, createdAt: new Date(current.createdAt).toISOString(), userAgent: current.userAgent,
  };
  const others = devices.filter(({ id }) => id !== current.id);
  const canRefresh = !loading && !action.busy && !confirm;
  const canManage = canRefresh && !loadError;
  const confirmation = confirm && <div className="auth-form account-session-confirmation" role="group"
      aria-label={confirm === "history" ? "Confirm clearing session history" : "Confirm session sign-out"}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        if (!action.busy) setConfirm(undefined);
      }}>
      <p>{confirm === "history" ? "Clear all session history, including entries you haven’t loaded? Your active sessions will stay signed in."
        : confirm === "others" ? "Sign out of all other devices? You’ll stay signed in here." : <>Sign out of {confirm.label}, signed in <time dateTime={confirm.device.createdAt}>{signInTime(confirm.device)}</time>?</>}</p>
      <div className="account-row-actions">
        <button type="button" className="secondary" onClick={applyConfirmation} disabled={action.busy || loading || !!loadError}>
          {confirm === "history" ? "Confirm clear history" : "Confirm sign out"}
        </button>
        <button ref={cancelButton} type="button" className="secondary" onClick={() => setConfirm(undefined)} disabled={action.busy}>Cancel</button>
      </div>
      {action.error && <p className="auth-message" role="alert">{action.error}</p>}
    </div>;
  const content = <div className="auth-settings account-sessions" data-page-reload-pending={(fullPage && loading && !overview) || undefined}>
    {loadError === "sign-in" && <p className="auth-message" role="alert">Your session has ended. Sign in to manage your devices.</p>}
    {loading && !overview && <p role="status">Loading sessions…</p>}
    {loadError === "sign-in" ? <div className="workspace-detail-actions"><Link className="secondary" href="/login?next=/settings/sessions">Sign in</Link></div>
      : <>
        {lastChecked && <p className="sessions-updated">Last checked <time dateTime={lastChecked.toISOString()}>
          {workspaceDateFormatter({ timeStyle: "medium" }).format(lastChecked)}</time>{loadError && " · Out of date"}</p>}
        {fullPage && totals && <dl className="session-counts" aria-label="Session counts">
          <div><dt>Active</dt><dd>{devices.length}</dd></div>
          <div><dt>Revoked</dt><dd>{totals.revoked}</dd></div>
          <div><dt>Expired</dt><dd>{totals.expired}</dd></div>
          <div><dt>Signed out</dt><dd>{totals.signed_out}</dd></div>
          {totals.ended > 0 && <div><dt>Ended</dt><dd>{totals.ended}</dd></div>}
        </dl>}
        <h3 className="session-section-heading"><Monitor size={16} aria-hidden="true" />This device</h3>
        <ul className="account-session-list"><DeviceCard device={currentDevice} current /></ul>
        <h3 className="session-section-heading"><Globe2 size={16} aria-hidden="true" />Other active devices</h3>
        {others.length > 0 ? <ul className="account-session-list">
          {others.map((device, index) => <DeviceCard key={device.id} device={device} sequence={index + 1}>
            <button type="button" className="secondary" disabled={!canManage}
              aria-label={`${fullPage ? "Revoke" : "Sign out"} ${deviceLabel(device, index)}, signed in ${signInTime(device)}`}
              onClick={(event) => askForConfirmation({ device, label: deviceLabel(device, index) }, event.currentTarget)}>{fullPage ? "Revoke" : "Sign out"}</button>
          </DeviceCard>)}
        </ul> : overview && !loadError && <p className="session-empty" role="status">
          {loading ? "Checking sessions…" : checkedOthers
            ? "You’re signed in only on this device. There’s nothing to revoke."
            : "No other active sessions."}
        </p>}
        <div className="account-sessions-actions">
          <button ref={refreshButton} type="button" className="secondary" disabled={!canRefresh}
            onClick={() => { action.clearFeedback(); void refresh(); }}>
            <RefreshCw size={15} aria-hidden="true" />{loadError ? "Retry" : "Refresh sessions"}
          </button>
          {(fullPage || others.length > 0) && <button type="button" className="secondary" disabled={!canManage}
            onClick={(event) => void checkOtherDevices(event.currentTarget)}>{fullPage ? "Revoke all other devices" : "Sign out other sessions"}</button>}
        </div>
        {loading && others.length > 0 && <p role="status">Checking sessions…</p>}
        {loadError === "retry" && <p className="auth-message" role="alert">
          {incomplete ? `${incomplete} Refresh to update the totals.` : "Sessions couldn’t be loaded. Try again."}
        </p>}
        {confirm !== "history" && confirmation}
        {action.notice && !loadError && <p role="status" className="account-notice">{action.notice}</p>}
        {fullPage && <section className="session-history" aria-labelledby="session-history-title">
          <div className="session-history-header">
            <h3 id="session-history-title">Session history</h3>
            {history.length > 0 && <button type="button" className="secondary" disabled={!canManage}
              onClick={(event) => askForConfirmation("history", event.currentTarget)}>Clear history</button>}
          </div>
          {history.length > 0 && <p>History stays here until you clear it. Your audit log is kept separately.</p>}
          {!!totals?.ended && <p>“Ended” means the reason was not recorded.</p>}
          {confirm === "history" && confirmation}
          {history.length > 0 ? <ul className="account-session-list">
            {history.map((entry) => <DeviceCard key={entry.id} device={entry} history={entry} />)}
          </ul> : overview && !loadError && <p className="session-empty">No past sessions recorded.</p>}
          {overview?.nextOffset != null && <button className="secondary session-more" type="button"
            disabled={!canManage} onClick={() => void refresh(overview.nextOffset ?? 0)}>Show more</button>}
        </section>}
      </>}
  </div>;
  if (!fullPage) return content;
  return <>
    <details className="appearance-card session-policy">
      <summary>Platform session policy<ChevronDown size={17} aria-hidden="true" /></summary>
      {overview && <p>By default, a password sign-in lasts up to 24 hours. With “Keep me signed in” selected,
        the session lasts up to {overview.durationDays} days after sign-in or renewal. Check the expiry on each device.</p>}
      <p>Revoking a session signs that device out immediately. The device must sign in again to regain access.</p>
    </details>
    <section className="appearance-card" aria-labelledby="device-sessions-title">
      <h2 id="device-sessions-title">Device sessions</h2>
      <p>Your current session appears first. Revoke other devices individually or all at once.</p>
      {content}
    </section>
  </>;
}

export function AccountSessionsSettings() {
  const { data, isPending, error, refetch } = useAccountSession();
  if (data) return <AccountSessions key={data.session.id} current={data.session} fullPage />;
  return <section className="appearance-card" aria-labelledby="device-sessions-title" data-page-reload-pending={(isPending && !error) || undefined}>
    <h2 id="device-sessions-title">Device sessions</h2>
    {isPending ? <p role="status">Checking your sign-in…</p> : error
      ? <><p role="alert">Your sign-in could not be checked.</p><button type="button" className="secondary" onClick={() => void refetch()}>Retry</button></>
      : <><p>Sign in to see and manage your active devices.</p><div className="workspace-detail-actions"><Link className="secondary" href="/login?next=/settings/sessions">Sign in</Link></div></>}
  </section>;
}
