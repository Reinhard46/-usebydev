import { inQuietHours, notificationPreferences } from "../settings/notification-preferences";
import type { NotificationPreferences, NoticeTopic, WorkspaceNotice } from "../settings/notification-preferences";

export const workspaceNoticeChange = "usebydev-notice-change";
const storagePrefix = "usebydev.notifications.";
let audio: AudioContext | undefined;

function activeScope() {
  return sessionStorage.getItem(storagePrefix + "scope") || localStorage.getItem(storagePrefix + "scope") || "browser";
}

export function noticeScope(scope: string) {
  try {
    sessionStorage.setItem(storagePrefix + "scope", scope);
    localStorage.setItem(storagePrefix + "scope", scope);
  } catch { /* Use browser defaults. */ }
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

export function playWorkspaceTone(kind: "sound" | "generationSound", settings?: NotificationPreferences, topic?: NoticeTopic) {
  try {
    const preferences = settings ?? notificationPreferences(readNotices("preferences." + activeScope(), {}));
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

export function addWorkspaceNotice(notice: Omit<WorkspaceNotice, "id">, tone: "sound" | "generationSound" = "sound") {
  try {
    const notices = readNotices<WorkspaceNotice[]>("activity.browser", []);
    writeNotices("activity.browser", [{ ...notice, id: crypto.randomUUID() }, ...notices].slice(0, 30));
    window.dispatchEvent(new Event(workspaceNoticeChange));
    playWorkspaceTone(tone, undefined, notice.topic);
  } catch {
    // Workspace actions still complete if browser storage is unavailable.
  }
}
