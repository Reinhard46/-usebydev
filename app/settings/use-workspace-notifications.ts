"use client";

import { useEffect, useRef, useState } from "react";
import { useAccountSession } from "../auth/client";
import { noticeScope, playWorkspaceTone, readNotices, workspaceNoticeChange, writeNotices } from "../build/workspace-notices";
import { notificationDefaults, notificationPreferences } from "./notification-preferences";
import type { NotificationPreferences, PreferenceKey, WorkspaceNotice } from "./notification-preferences";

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
  const session = useAccountSession();
  const userId = session.data?.user.id;
  const scope = userId ?? "browser";
  const [snapshot, setSnapshot] = useState<PreferenceSnapshot>();
  const [feed, setFeed] = useState<{ scope: string; notices: WorkspaceNotice[] }>();
  const [local, setLocal] = useState<{ scope: string; notices: WorkspaceNotice[]; dismissed: string[] }>();
  const [feedback, setFeedback] = useState("");
  const [failure, setFailure] = useState("");
  const [loadingError, setLoadingError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const savedPreferences = useRef<PreferenceSnapshot | undefined>(undefined);
  const pending = useRef(new Set<PreferenceChange>());
  const saveQueue = useRef(Promise.resolve(false));
  const version = useRef(0);
  const lastAccountNotice = useRef<{ scope: string; id?: string } | undefined>(undefined);
  const identity = useRef(scope);

  const preferences = snapshot?.scope === scope ? snapshot.preferences : notificationDefaults;

  useEffect(() => {
    identity.current = scope;
    if (session.isPending && !userId) return;
    noticeScope(scope);

    function readLocal() {
      setLocal({
        scope,
        notices: readNotices("activity.browser", []),
        dismissed: readNotices("dismissed." + scope, []),
      });
      if (!userId) {
        const saved = { scope, preferences: notificationPreferences(readNotices("preferences." + scope, {})) };
        savedPreferences.current = saved;
        setSnapshot(showPendingPreferences(saved, pending.current));
      }
    }
    readLocal();
    window.addEventListener(workspaceNoticeChange, readLocal);
    window.addEventListener("storage", readLocal);
    return () => {
      window.removeEventListener(workspaceNoticeChange, readLocal);
      window.removeEventListener("storage", readLocal);
    };
  }, [scope, session.isPending, userId]);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    let requesting = false;
    async function refresh() {
      if (requesting || document.hidden) return;
      requesting = true;
      const readVersion = version.current;
      try {
        const response = await fetch("/api/auth/workspace-notifications", { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Notifications could not be loaded.");
        const next = await response.json() as { preferences: NotificationPreferences; notices: WorkspaceNotice[] };
        if (controller.signal.aborted) return;
        const saved = notificationPreferences(next.preferences);
        if (!pending.current.size && readVersion === version.current) {
          const confirmed = { scope, preferences: saved };
          savedPreferences.current = confirmed;
          setSnapshot(confirmed);
          try { writeNotices("preferences." + scope, saved); } catch { /* Account settings are saved on the server. */ }
          const last = lastAccountNotice.current;
          const first = next.notices[0];
          if (first && last?.scope === scope && first.id !== last.id && saved[first.topic]) playWorkspaceTone("sound", saved);
        }
        lastAccountNotice.current = { scope, id: next.notices[0]?.id };
        setFeed({ scope, notices: next.notices });
        setLoadingError(false);
      } catch {
        if (!controller.signal.aborted) setLoadingError(true);
      } finally {
        requesting = false;
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30000);
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [userId, scope, retry]);

  async function save<Key extends PreferenceKey>(key: Key, value: NotificationPreferences[Key]) {
    const saved = savedPreferences.current;
    if (saved?.scope !== scope) return false;
    const patch: Partial<NotificationPreferences> = { [key]: value };
    if (key === "quiet" && value) patch.quietZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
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
        if (userId) {
          const response = await fetch("/api/auth/workspace-notifications/preferences", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch),
          });
          if (!response.ok) throw new Error("Preference not saved.");
        }
        const updated = { ...confirmed.preferences, ...patch };
        try { writeNotices("preferences." + scope, updated); } catch (error) { if (!userId) throw error; }
        if (identity.current !== scope) return false;
        savedPreferences.current = { scope, preferences: updated };
        if (typeof value !== "boolean") setFeedback("Notification preferences saved.");
        return true;
      } catch {
        if (identity.current === scope) setFailure("This preference couldn’t be saved. Try again.");
        return false;
      } finally {
        version.current++;
        pending.current.delete(change);
        const confirmed = savedPreferences.current;
        if (identity.current === scope && confirmed?.scope === scope) {
          setSnapshot(showPendingPreferences(confirmed, pending.current));
        }
        setBusy(pending.current.size > 0);
      }
    });
    return saveQueue.current;
  }

  function dismiss(id: string) {
    const previous = local?.scope === scope ? local : { scope, notices: [], dismissed: [] };
    const next = { ...previous, dismissed: [id, ...previous.dismissed.filter((item) => item !== id)].slice(0, 200) };
    try {
      writeNotices("dismissed." + scope, next.dismissed);
      setLocal(next);
      window.dispatchEvent(new Event(workspaceNoticeChange));
    } catch {
      setFailure("This notification couldn’t be dismissed. Try again.");
    }
  }

  const localNotices = local?.scope === scope ? local : undefined;
  const accountNotices = feed?.scope === scope ? feed.notices : [];
  const notices = preferences.inApp
    ? [...(localNotices?.notices ?? []), ...accountNotices].filter(({ id, topic }) =>
      preferences[topic] && !localNotices?.dismissed.includes(id))
    : [];

  return {
    preferences, notices, busy, feedback, failure, loadingError: Boolean(userId && loadingError),
    ready: snapshot?.scope === scope, save, dismiss, retry: () => setRetry((value) => value + 1),
  };
}

export type WorkspaceNotifications = ReturnType<typeof useWorkspaceNotifications>;
