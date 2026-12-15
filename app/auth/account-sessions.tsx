"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, CircleCheck, Globe2, Monitor, RefreshCw, Smartphone, Tablet } from "lucide-react";
import { workspaceDateFormatter } from "../settings/workspace-region";
import { authClient, useAccountSession } from "./client";
import type { AccountSession } from "./client";
import type { SessionDevice, SessionHistoryEntry, SessionOverview } from "./session-history";
import { requireAccountSuccess, useAccountAction } from "./use-account-action";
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

function DeviceCard({ device, current, history, children }: {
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
    [history?.status === "revoked" ? "Revoked" : "Expired", history?.endedAt],
  ];
  return <li className="session-device" data-current={current || undefined}>
    <span className="session-device-icon"><Icon size={22} aria-hidden="true" /></span>
    <div className="session-device-info">
      <div className="session-device-title"><strong>{current ? "This device" : name}</strong><span className="session-device-kind">{kind}</span></div>
      {(current || device.ipAddress) && <p>{current ? name : ""}{current && device.ipAddress ? " · " : ""}{device.ipAddress}</p>}
      <div className="session-device-dates">
        {fields.map(([label, value]) => value && <span key={label}>{label} <time dateTime={value}>{dates.format(new Date(value))}</time></span>)}
      </div>
    </div>
    {current ? <span className="account-badge account-badge-current">Current</span>
      : history ? <span className="account-badge" data-status={history.status}>{history.status === "revoked" ? "Revoked" : "Expired"}</span>
      : children}
  </li>;
}

type Confirmation = SessionDevice | "others" | "history";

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

  const refresh = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setCheckedOthers(false);
    setLoadError(undefined);
    try {
      const response = await fetch("/api/auth/workspace-session-overview", { signal, cache: "no-store" });
      if (signal?.aborted) return;
      if (!response.ok) {
        setLoadError(response.status === 401 ? "sign-in" : "retry");
        return;
      }
      const latest = await response.json() as SessionOverview;
      if (signal?.aborted) return;
      setOverview(latest);
      return latest;
    } catch {
      if (!signal?.aborted) setLoadError("retry");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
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
    if (!confirm) return;
    void action.run(async () => {
      if (confirm === "others") {
        const result = await authClient.revokeOtherSessions({ query: {} });
        requireAccountSuccess(result);
        if (!result.data?.status) throw new Error("The other sessions could not be signed out. Try again.");
      } else {
        const target = confirm === "history" ? "history/clear" : `${encodeURIComponent(confirm.id)}/revoke`;
        const response = await fetch(`/api/auth/workspace-sessions/${target}`, { method: "POST" });
        if (!response.ok) throw new Error(confirm === "history" ? "History could not be cleared. Try again." : "The session could not be signed out. Try again.");
      }
      setOverview((previous) => {
        if (!previous) return previous;
        if (confirm === "history") return { ...previous, history: [] };
        return {
          ...previous,
          devices: previous.devices.filter(({ id }) => confirm === "others" ? id === current.id : id !== confirm.id),
        };
      });
      confirmationTrigger.current = null;
      setConfirm(undefined);
      await refresh();
      action.setNotice(confirm === "others" ? "Other sessions signed out." : confirm === "history" ? "Session history cleared." : "Session signed out.");
      requestAnimationFrame(() => refreshButton.current?.focus());
    });
  }

  const devices = overview?.devices ?? [];
  const history = overview?.history ?? [];
  const revokedCount = history.filter(({ status }) => status === "revoked").length;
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
      <p>{confirm === "history" ? "Clear the record of revoked and expired sessions? Your active sessions will stay signed in."
        : confirm === "others" ? "Sign out of all other devices? You’ll stay signed in here." : `Sign out of ${describeDevice(confirm.userAgent ?? "").name}?`}</p>
      <div className="account-row-actions">
        <button type="button" className="secondary" onClick={applyConfirmation} disabled={action.busy}>
          {confirm === "history" ? "Confirm clear history" : "Confirm sign out"}
        </button>
        <button ref={cancelButton} type="button" className="secondary" onClick={() => setConfirm(undefined)} disabled={action.busy}>Cancel</button>
      </div>
      {action.error && <p className="auth-message" role="alert">{action.error}</p>}
    </div>;
  const content = <div className="auth-settings account-sessions" data-page-reload-pending={(fullPage && loading) || undefined}>
    {loadError === "sign-in" && <p className="auth-message" role="alert">Your session has ended. Sign in to manage your devices.</p>}
    {loading && !overview && <p role="status">Loading sessions…</p>}
    {loadError === "sign-in" ? <div className="workspace-detail-actions"><Link className="secondary" href="/login?next=/settings/sessions">Sign in</Link></div>
      : <>
        {fullPage && overview && <dl className="session-counts" aria-label="Session counts">
          <div><dt>Active</dt><dd>{devices.length}</dd></div>
          <div><dt>Revoked</dt><dd>{revokedCount}</dd></div>
          <div><dt>Expired</dt><dd>{history.length - revokedCount}</dd></div>
        </dl>}
        <h3 className="session-section-heading"><Monitor size={16} aria-hidden="true" />This device</h3>
        <ul className="account-session-list"><DeviceCard device={currentDevice} current /></ul>
        <h3 className="session-section-heading"><Globe2 size={16} aria-hidden="true" />Other active devices</h3>
        {others.length > 0 ? <ul className="account-session-list">
          {others.map((device) => <DeviceCard key={device.id} device={device}>
            <button type="button" className="secondary" disabled={!canManage}
              aria-label={`${fullPage ? "Revoke" : "Sign out"} ${describeDevice(device.userAgent ?? "").name} session`}
              onClick={(event) => askForConfirmation(device, event.currentTarget)}>{fullPage ? "Revoke" : "Sign out"}</button>
          </DeviceCard>)}
        </ul> : overview && !loadError && <p className="session-empty" role="status">
          {loading ? "Checking sessions…" : checkedOthers
            ? <><CircleCheck size={16} aria-hidden="true" />You’re signed in only on this device. There’s nothing to revoke.</>
            : "No other active sessions."}
        </p>}
        <div className="account-sessions-actions">
          <button ref={refreshButton} type="button" className="secondary" disabled={!canRefresh}
            onClick={() => { action.clearFeedback(); void refresh(); }}>
            <RefreshCw size={15} aria-hidden="true" />{loadError ? "Retry" : "Refresh sessions"}
          </button>
          {(fullPage || others.length > 0) && <button type="button" className={fullPage ? "secondary session-revoke-all" : "secondary"}
            disabled={!canRefresh}
            onClick={(event) => void checkOtherDevices(event.currentTarget)}>{fullPage ? "Revoke all other devices" : "Sign out other sessions"}</button>}
        </div>
        {loading && others.length > 0 && <p role="status">Checking sessions…</p>}
        {loadError === "retry" && <p className="auth-message" role="alert">Sessions couldn’t be loaded. Try again.</p>}
        {confirm !== "history" && confirmation}
        {action.notice && <p role="status" className="account-notice">{action.notice}</p>}
        {fullPage && <section className="session-history" aria-labelledby="session-history-title">
          <div className="session-history-header">
            <h3 id="session-history-title">Session history</h3>
            {history.length > 0 && <button type="button" className="secondary" disabled={!canManage}
              onClick={(event) => askForConfirmation("history", event.currentTarget)}>Clear history</button>}
          </div>
          {confirm === "history" && confirmation}
          {history.length > 0 ? <ul className="account-session-list">
            {history.map((entry) => <DeviceCard key={entry.id} device={entry} history={entry} />)}
          </ul> : overview && !loadError && <p className="session-empty">No revoked or expired sessions recorded.</p>}
        </section>}
      </>}
  </div>;
  if (!fullPage) return content;
  return <>
    <details className="appearance-card session-policy">
      <summary>Platform session policy<ChevronDown size={17} aria-hidden="true" /></summary>
      {overview && <p>Sessions expire {overview.durationDays} days after sign-in or their latest renewal.</p>}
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
