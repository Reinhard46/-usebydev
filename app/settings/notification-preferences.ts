export const notificationDefaults = {
  security: true, account: true, connectors: true, projects: true, billing: true, team: true,
  transfers: true, dns: true, ssl: true, registrant: true,
  emailProjects: true, emailMentions: true, emailBilling: true,
  inApp: true, sound: false, generationSound: true, push: false,
  quiet: false, quietStart: "22:00", quietEnd: "07:00", quietZone: "UTC",
};

export type NotificationPreferences = typeof notificationDefaults;
export type PreferenceKey = keyof NotificationPreferences;
export type SwitchKey = { [Key in PreferenceKey]: NotificationPreferences[Key] extends boolean ? Key : never }[PreferenceKey];
export type NoticeTopic = "security" | "account" | "connectors" | "projects" | "billing" | "team";

export type WorkspaceNotice = {
  id: string;
  topic: NoticeTopic;
  title: string;
  detail?: string;
  projectId?: string;
  ticketId?: string;
  createdAt?: string;
};

export function notificationPreferences(input: unknown): NotificationPreferences {
  const preferences = { ...notificationDefaults };
  if (!input || typeof input !== "object") return preferences;
  for (const [key, value] of Object.entries(input)) {
    if (validNotificationPreference(key, value)) Object.assign(preferences, { [key]: value });
  }
  return preferences;
}

export function validNotificationPreference(key: string, value: unknown): key is PreferenceKey {
  if (!Object.hasOwn(notificationDefaults, key)) return false;
  if (key === "quietStart" || key === "quietEnd") return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (key === "quietZone") {
    if (typeof value !== "string" || value.length > 80) return false;
    try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
  }
  return typeof value === "boolean";
}

export function inQuietHours(preferences: NotificationPreferences, now = new Date()) {
  if (!preferences.quiet) return false;
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: preferences.quietZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(now);
  const { quietStart, quietEnd } = preferences;
  return quietStart < quietEnd ? time >= quietStart && time < quietEnd : time >= quietStart || time < quietEnd;
}
