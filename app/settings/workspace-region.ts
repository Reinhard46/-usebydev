export const dateFormats = [
  { value: "dmy", label: "DD/MM/YYYY" },
  { value: "mdy", label: "MM/DD/YYYY" },
  { value: "ymd", label: "YYYY-MM-DD" },
] as const;

export const workspaceLanguages = [
  { value: "en-GB", label: "🇬🇧  English (UK)" },
  { value: "es", label: "🇪🇸  Español" },
  { value: "fr", label: "🇫🇷  Français" },
  { value: "de", label: "🇩🇪  Deutsch" },
] as const;

export type WorkspaceLanguage = (typeof workspaceLanguages)[number]["value"];

export type WorkspaceRegion = {
  locale: WorkspaceLanguage;
  dateFormat: (typeof dateFormats)[number]["value"];
  timeZone: string;
  weekStart: "monday" | "sunday";
  currency: "GBP" | "EUR" | "USD" | "CAD" | "AUD" | "JPY";
};

export const defaultWorkspaceRegion: WorkspaceRegion = {
  locale: "en-GB",
  dateFormat: "dmy",
  timeZone: "Europe/London",
  weekStart: "monday",
  currency: "GBP",
};

const storageKey = "usebydev.workspace-region.v1";
const legacyDateKey = "usebydev.date-format.v1";
const currencies = new Set<string>(["GBP", "EUR", "USD", "CAD", "AUD", "JPY"]);

function validTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || !value) return false;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function loadWorkspaceRegion(): WorkspaceRegion {
  if (typeof window === "undefined") return defaultWorkspaceRegion;

  const localTimeZone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  const defaults = {
    ...defaultWorkspaceRegion,
    timeZone: localTimeZone || defaultWorkspaceRegion.timeZone,
  };

  try {
    const legacy = window.localStorage.getItem(legacyDateKey);
    const migrated = legacy === "en-US" ? "mdy" : legacy === "en-CA" ? "ymd" : defaults.dateFormat;
    const stored = JSON.parse(window.localStorage.getItem(storageKey) ?? "null") as Partial<WorkspaceRegion> | null;

    return {
      dateFormat: stored?.dateFormat && dateFormats.some(({ value }) => value === stored.dateFormat)
        ? stored.dateFormat : migrated,
      locale: workspaceLanguages.find(({ value }) => value === stored?.locale)?.value ?? defaults.locale,
      timeZone: validTimeZone(stored?.timeZone) ? stored.timeZone : defaults.timeZone,
      weekStart: stored?.weekStart === "sunday" ? "sunday" : defaults.weekStart,
      currency: stored?.currency && currencies.has(stored.currency) ? stored.currency : defaults.currency,
    };
  } catch {
    return defaults;
  }
}

export function saveWorkspaceRegion(preferences: WorkspaceRegion) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(preferences));
    return true;
  } catch {
    return false;
  }
}

export function workspaceDateFormatter(
  options: Intl.DateTimeFormatOptions = {},
  preferences = loadWorkspaceRegion(),
): Pick<Intl.DateTimeFormat, "format"> {
  const locale = preferences.locale === "en-GB" && preferences.dateFormat === "mdy"
    ? "en-US"
    : preferences.locale;
  const timeZone = options.timeZone ?? preferences.timeZone;
  const numericDate = options.year && options.day && (options.month === "numeric" || options.month === "2-digit");
  if (options.dateStyle !== "short" && !numericDate) {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone });
  }

  const date = new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const timeOptions: Intl.DateTimeFormatOptions = options.timeStyle
    ? { timeStyle: options.timeStyle }
    : { hour: options.hour, minute: options.minute, second: options.second, hour12: options.hour12, timeZoneName: options.timeZoneName };
  const time = options.timeStyle || options.hour || options.minute || options.second
    ? new Intl.DateTimeFormat(locale, { ...timeOptions, timeZone }) : null;

  return {
    format(value) {
      const parts = date.formatToParts(value);
      const year = parts.find((part) => part.type === "year")?.value;
      const month = parts.find((part) => part.type === "month")?.value;
      const day = parts.find((part) => part.type === "day")?.value;
      const formatted = preferences.dateFormat === "ymd" ? `${year}-${month}-${day}`
        : preferences.dateFormat === "mdy" ? `${month}/${day}/${year}` : `${day}/${month}/${year}`;
      return time ? `${formatted}, ${time.format(value)}` : formatted;
    },
  };
}
