import { useAccountSession } from "../auth/client";
import { useProjectStorage } from "./project-scope";
import { historyKey, validNotices } from "../settings/notification-history";
import { inQuietHours, notificationPreferences } from "../settings/notification-preferences";
import type { NotificationPreferences, NoticeTopic, WorkspaceNotice } from "../settings/notification-preferences";

export const workspaceNoticeChange = "usebydev-notice-change";
const storagePrefix = "usebydev.notifications.";
let audio: AudioContext | undefined;

export function useNotificationIdentity() {
  const session = useAccountSession();
  // Use the same verified scope as the surrounding workspace. A background
  // guest check must not temporarily clear the switches or their focus.
  const store = useProjectStorage();
  const userId = store.userId ?? undefined;
  const scope = store.projectStorageKey ? userId ?? "browser" : undefined;
  return { scope, userId, session };
}

export function readNotices<T>(key: string, fallback: T): T {
  try {
    const value = JSON.parse(localStorage.getItem(storagePrefix + key) ?? "null") as T | null;
    return Array.isArray(fallback) && !Array.isArray(value) ? fallback : value ?? fallback;
  } catch { return fallback; }
}

export function writeNotices(key: string, value: unknown) {
  localStorage.setItem(storagePrefix + key, JSON.stringify(value));
}

export function playWorkspaceTone(kind: "sound" | "generationSound", settings?: NotificationPreferences, topic?: NoticeTopic, scope?: string) {
  try {
    if (!settings && !scope) return;
    const preferences = settings ?? notificationPreferences(readNotices("preferences." + scope, {}));
    if (!preferences[kind] || inQuietHours(preferences) ||
      (kind === "sound" && (!preferences.inApp || (topic && !preferences[topic])))) return;
    audio ??= new AudioContext();
    void audio.resume().catch(() => undefined);
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    const start = audio.currentTime;
    oscillator.frequency.setValueAtTime(kind === "generationSound" ? 540 : 430, start);
    oscillator.frequency.linearRampToValueAtTime(kind === "generationSound" ? 730 : 540, start + .13);
    volume.gain.setValueAtTime(.045, start);
    volume.gain.exponentialRampToValueAtTime(.001, start + .22);
    oscillator.connect(volume);
    volume.connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + .23);
    oscillator.onended = () => { oscillator.disconnect(); volume.disconnect(); };
  } catch {
    // Audio availability varies with device permissions.
  }
}

export function addWorkspaceNotice(scope: string | undefined, notice: Omit<WorkspaceNotice, "id">, tone: "sound" | "generationSound" = "sound") {
  if (!scope) return;
  try {
    const key = historyKey(scope);
    const notices = validNotices(readNotices(key, []));
    const next = { ...notice, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
    writeNotices(key, [next, ...notices].slice(0, 30));
    window.dispatchEvent(new Event(workspaceNoticeChange));
    playWorkspaceTone(tone, undefined, notice.topic, scope);
  } catch {
    // The project action still succeeds if browser storage is unavailable.
  }
}

// The same allowance can be visible in the editor and in settings.
export function notifyLowAllowance(scope: string, remaining: number, resetsAt: number) {
  if (remaining < 0 || remaining > 3 || resetsAt <= Date.now()) return;
  try {
    const prefs = notificationPreferences(readNotices("preferences." + scope, {}));
    if (!prefs.inApp || !prefs.billing) return;
    const key = "build-warning." + scope;
    const previous = readNotices(key, { reset: 0, exhausted: false });
    if (previous.reset === resetsAt && (remaining > 0 || previous.exhausted)) return;
    writeNotices(key, { reset: resetsAt, exhausted: remaining === 0 });
    addWorkspaceNotice(scope, {
      topic: "billing",
      title: remaining ? "Daily AI requests running low" : "Daily AI limit reached",
      detail: (remaining === 1 ? "One request remained" : remaining + " requests remained") +
        " at the last check. Your allowance resets at " +
        new Date(resetsAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",timeZoneName:"short"}) + ".",
    });
  } catch { /* Notifications are optional when browser storage is unavailable. */ }
}
