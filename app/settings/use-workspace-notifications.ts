"use client";

import { useEffect, useRef, useState } from "react";
import { playWorkspaceTone, readNotices, useNotificationIdentity, workspaceNoticeChange, writeNotices } from "../build/workspace-notices";
import { loadPublishNotifications, publishNotificationsKey, setPublishNotification } from "../build/publish-notifications";
import { historyKey, latestNotices, validNotices } from "./notification-history";
import { notificationDefaults, notificationPreferences, patchBrowserPreferences, readBrowserPreferences } from "./notification-preferences";
import type { NotificationPreferences, PreferenceKey, WorkspaceNotice } from "./notification-preferences";

const browserPreferencesKey = "usebydev.notifications.preferences.browser";
// Accessing window.localStorage itself can fail in a restricted browser.
const browserStorage = {
  getItem: (key: string) => window.localStorage.getItem(key),
  setItem: (key: string, value: string) => window.localStorage.setItem(key, value),
};

type PreferenceSnapshot = { scope: string; preferences: NotificationPreferences };
type PreferenceChange = { scope: string; patch: Partial<NotificationPreferences> };

function showPendingPreferences(saved: PreferenceSnapshot, changes: Set<PreferenceChange>): PreferenceSnapshot {
  let preferences = saved.preferences;
  for (const change of changes) {
    if (change.scope === saved.scope) preferences = { ...preferences, ...change.patch };
  }
  return { ...saved, preferences };
}

export function useWorkspaceNotifications() {
  const { scope, userId, session } = useNotificationIdentity();
  const [snapshot, setSnapshot] = useState<PreferenceSnapshot>();
  const [feed, setFeed] = useState<{ scope: string; notices: WorkspaceNotice[] }>();
  const [local, setLocal] = useState<{ scope: string; notices: WorkspaceNotice[]; publish: string[] }>();
  const [feedback, setFeedback] = useState("");
  const [failure, setFailure] = useState("");
  const [loadingError, setLoadingError] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const resumeRefresh = useRef<(() => void) | null>(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const savedPreferences = useRef<PreferenceSnapshot | undefined>(undefined);
  const pending = useRef(new Set<PreferenceChange>());
  const saveQueue = useRef(Promise.resolve(false));
  const version = useRef(0);
  const previousFeed = useRef<{ scope: string; ids: Set<string> } | undefined>(undefined);
  const identity = useRef(scope);
  const hasQuietZone = useRef(false);

  const current = scope && snapshot?.scope === scope ? snapshot : undefined;
  const ready = !!current && (!!userId || !loadingError);
  const preferences = current?.preferences ?? notificationDefaults;

  useEffect(() => {
    identity.current = scope;
    hasQuietZone.current = false;
    savedPreferences.current = undefined;
    previousFeed.current = undefined;
    setRetrying(false);
    setSnapshot(undefined);
    setFeed(undefined);
    setLoadingError(false);
    setFailure("");
    setFeedback("");
    if (!scope) return;
    const owner = scope;

    function readLocal() {
      setLocal({
        scope: owner,
        notices: validNotices(readNotices(historyKey(owner), [])),
        publish: loadPublishNotifications(owner),
      });
      if (!userId) {
        const stored = readBrowserPreferences(browserStorage, browserPreferencesKey);
        setLoadingError(!stored.ok);
        if (!stored.ok) return;
        hasQuietZone.current = typeof stored.record.quietZone === "string";
        const saved = { scope: owner, preferences: stored.preferences };
        savedPreferences.current = saved;
        setSnapshot(showPendingPreferences(saved, pending.current));
      }
    }

    function onStorage(event: StorageEvent) {
      if (event.key === null || event.key === publishNotificationsKey(owner)
        || event.key === "usebydev.notifications." + historyKey(owner)
        || event.key === "usebydev.notifications.preferences." + owner) readLocal();
    }

    readLocal();
    window.addEventListener(workspaceNoticeChange, readLocal);
    window.addEventListener("storage", onStorage);
    return () => {
      identity.current = undefined;
      window.removeEventListener(workspaceNoticeChange, readLocal);
      window.removeEventListener("storage", onStorage);
    };
  }, [scope, userId]);

  useEffect(() => {
    if (!userId || !scope) return;
    const owner = userId;
    const controller = new AbortController();
    let reading = false;
    let requested = false;
    async function refresh() {
      if (controller.signal.aborted || document.hidden) return;
      if (reading || pending.current.size) {
        requested = true;
        return;
      }
      requested = false;
      reading = true;
      const readVersion = version.current;
      try {
        const response = await fetch("/api/auth/workspace-notifications", { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const next = await response.json();
        if (controller.signal.aborted) return;
        if (next?.accountId !== owner || !next.preferences || !Array.isArray(next.notices)) throw new Error();
        const saved = notificationPreferences(next.preferences);
        const notices = validNotices(next.notices);
        if (readVersion !== version.current || pending.current.size) {
          requested = true;
          return;
        }
        hasQuietZone.current = next.hasQuietZone === true;
        const current = { scope: owner, preferences: saved };
        savedPreferences.current = current;
        setSnapshot(current);
        try { writeNotices("preferences." + owner, saved); } catch { /* Server preferences are authoritative. */ }
        const last = previousFeed.current;
        const first = notices[0];
        if (first && last?.scope === owner && !last.ids.has(first.id) && saved[first.topic]) {
          playWorkspaceTone("sound", saved);
        }
        previousFeed.current = { scope: owner, ids: new Set(notices.map((notice) => notice.id)) };
        setFeed({ scope: owner, notices });
        setLoadingError(false);
      } catch {
        if (!controller.signal.aborted && readVersion === version.current) setLoadingError(true);
      } finally {
        reading = false;
        if (!controller.signal.aborted) {
          setRetrying(false);
          if (requested) void refresh();
        }
      }
    }
    function changed(event: StorageEvent) {
      if (event.key === "usebydev.notifications.refresh." + owner) void refresh();
    }
    // A storage event may arrive while this tab is writing a different field.
    resumeRefresh.current = () => { if (requested) void refresh(); };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("storage", changed);
    return () => {
      resumeRefresh.current = null;
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("storage", changed);
    };
  }, [userId, scope, retry]);

  function signalRefresh(owner: string) {
    try { writeNotices("refresh." + owner, crypto.randomUUID()); } catch { /* Other tabs also poll. */ }
  }

  async function save<Key extends PreferenceKey>(key: Key, value: NotificationPreferences[Key], feedbackMode: "inline" | "page" = "page") {
    const saved = savedPreferences.current;
    if (!ready || !scope || saved?.scope !== scope) return false;
    const patch: Partial<NotificationPreferences> = { [key]: value };
    if (key === "quiet" && value && !hasQuietZone.current) patch.quietZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const change = { scope, patch };
    pending.current.add(change);
    version.current++;
    setBusy(true);
    setFeedback("");
    setFailure("");
    const next = showPendingPreferences(saved, pending.current);
    setSnapshot(next);
    if ((key === "sound" || key === "generationSound") && value) playWorkspaceTone(key, next.preferences);

    saveQueue.current = saveQueue.current.then(async () => {
      try {
        const confirmed = savedPreferences.current;
        if (identity.current !== scope || confirmed?.scope !== scope) return false;
        if (!userId) {
          const commit = () => patchBrowserPreferences(browserStorage, browserPreferencesKey, patch);
          const result = navigator.locks ? await navigator.locks.request(browserPreferencesKey, commit) : commit();
          if (identity.current !== scope) return false;
          if (!result.ok) {
            setLoadingError(true);
            return false;
          }
          savedPreferences.current = { scope, preferences: result.preferences };
          hasQuietZone.current = typeof result.record.quietZone === "string";
          setLoadingError(false);
        } else {
          const response = await fetch("/api/auth/workspace-notifications/preferences", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accountId: userId, changes: patch }),
          });
          if (!response.ok || (await response.json()).status !== true) throw new Error();
          signalRefresh(userId);
          if (identity.current !== scope) return false;
          const updated = { ...confirmed.preferences, ...patch };
          const cached = { ...updated, quietZone: patch.quietZone || (hasQuietZone.current ? updated.quietZone : undefined) };
          try { writeNotices("preferences." + scope, cached); } catch { /* Server already confirmed the edit. */ }
          if (patch.quietZone) hasQuietZone.current = true;
          savedPreferences.current = { scope, preferences: updated };
        }
        if (typeof value !== "boolean") setFeedback("Notification preferences saved.");
        return true;
      } catch {
        if (feedbackMode === "page" && identity.current === scope && !Array.from(pending.current).some(
          entry => entry !== change && entry.scope === scope && key in entry.patch
        )) setFailure("This preference couldn’t be saved. Try again.");
        return false;
      } finally {
        version.current++;
        pending.current.delete(change);
        const confirmed = savedPreferences.current;
        if (identity.current === scope && confirmed?.scope === scope) {
          setSnapshot(showPendingPreferences(confirmed, pending.current));
        }
        setBusy(pending.current.size > 0);
        if (!pending.current.size) resumeRefresh.current?.();
      }
    });
    return saveQueue.current;
  }

  function dismissPublish(id: string) {
    if (!setPublishNotification(scope, id, false)) {
      setFailure("Could not dismiss this publishing alert. Try again.");
      return false;
    }
    setFailure("");
    return true;
  }

  async function dismiss(id: string) {
    if (!scope) return false;
    try {
      if (local?.scope === scope && local.notices.some((notice) => notice.id === id)) {
        const key = historyKey(scope);
        writeNotices(key, validNotices(readNotices(key, [])).filter((notice) => notice.id !== id));
        window.dispatchEvent(new Event(workspaceNoticeChange));
      } else if (userId && feed?.scope === scope) {
        const response = await fetch("/api/auth/workspace-notifications/dismiss", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accountId: userId, id }),
        });
        if (!response.ok || (await response.json()).status !== true) throw new Error();
        if (identity.current !== scope) return false;
        version.current++;
        setFeed((current) => current?.scope === scope
          ? { scope, notices: current.notices.filter((notice) => notice.id !== id) } : current);
        signalRefresh(scope);
      } else return false;
      setFailure("");
      return true;
    } catch {
      if (identity.current === scope) setFailure("Could not dismiss this notification. Try again.");
      return false;
    }
  }

  const currentLocal = scope && local?.scope === scope ? local : undefined;
  const accountNotices = scope && feed?.scope === scope ? feed.notices : [];
  const notices = ready && preferences.inApp
    ? latestNotices(currentLocal?.notices ?? [], accountNotices).filter(({ topic }) => preferences[topic])
    : [];

  return {
    scope, preferences, notices, busy, feedback, failure, ready, hasSnapshot: !!current, save, dismiss, dismissPublish,
    publishAlerts: ready ? currentLocal?.publish ?? [] : [],
    loadingError: !!session.error || loadingError,
    retrying,
    sessionError: !!session.error,
    retry: () => {
      if (session.error) void session.refetch();
      else if (!userId) window.dispatchEvent(new Event(workspaceNoticeChange));
      else {
        setRetrying(true);
        setRetry((value) => value + 1);
      }
    },
  };
}

export type WorkspaceNotifications = ReturnType<typeof useWorkspaceNotifications>;
