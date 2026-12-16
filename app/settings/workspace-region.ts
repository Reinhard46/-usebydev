export const dateFormats = [
  { value: "dmy", label: "DD/MM/YYYY" },
  { value: "mdy", label: "MM/DD/YYYY" },
  { value: "ymd", label: "YYYY-MM-DD" },
] as const;

// The first seven English regions are the quick choices in the language menu.
export const languageRegions = {
  en: ["GB", "US", "AU", "CA", "IE", "NZ", "IN", "ZA", "SG", "PH", "NG", "KE", "GH", "HK", "MT", "MY", "JM", "TT", "BB", "UG", "ZW", "ZM", "NA", "TZ", "MU"],
  es: ["ES", "MX", "AR", "BO", "CL", "CO", "CR", "CU", "DO", "EC", "SV", "GQ", "GT", "HN", "NI", "PA", "PY", "PE", "PR", "UY", "VE", "US"],
  fr: ["FR", "BE", "CA", "CH", "LU", "MC", "DZ", "MA", "TN", "SN", "CI", "CM", "CD", "BF", "BJ", "MG", "ML", "NE", "GA", "CG", "HT", "RW", "TG", "MU", "RE"],
  de: ["DE", "AT", "CH", "BE", "LU", "LI"],
  pt: ["BR", "PT", "AO", "MZ", "CV", "GW", "ST", "TL"],
  it: ["IT", "CH", "SM"],
  nl: ["NL", "BE", "SR", "CW"],
  sq: ["AL", "XK", "MK"],
  zh: ["CN", "TW", "HK", "SG"],
  ja: ["JP"],
  ko: ["KR"],
  pl: ["PL"],
  ro: ["RO", "MD"],
  tr: ["TR", "CY"],
  hi: ["IN"],
  el: ["GR", "CY"],
  sv: ["SE", "FI"],
  uk: ["UA"],
  ar: ["EG", "SA", "AE", "MA", "IQ", "JO", "DZ", "QA", "KW", "BH", "OM", "LB", "TN"],
} as const;

export type WorkspaceLanguage = keyof typeof languageRegions;
type WorkspaceLocale = {
  [L in WorkspaceLanguage]: `${L}-${(typeof languageRegions)[L][number]}`
}[WorkspaceLanguage];

function readLocale(value: unknown): WorkspaceLocale {
  // Older preferences stored these languages without their region.
  if (value === "es") return "es-ES";
  if (value === "fr") return "fr-FR";
  if (value === "de") return "de-DE";
  if (typeof value === "string" && /^[a-z]{2}-[A-Z]{2}$/.test(value)) {
    const [language, region] = value.split("-");
    const regions: readonly string[] | undefined = languageRegions[language as WorkspaceLanguage];
    if (regions?.includes(region)) return value as WorkspaceLocale;
  }
  return defaultWorkspaceRegion.locale;
}

export const storeCurrencies = [
  { value: "GBP", prefix: "🇬🇧", label: "GBP £" },
  { value: "USD", prefix: "🇺🇸", label: "USD $" },
  { value: "EUR", prefix: "🇪🇺", label: "EUR €" },
  { value: "AUD", prefix: "🇦🇺", label: "AUD AU$" },
  { value: "CAD", prefix: "🇨🇦", label: "CAD CA$" },
  { value: "CHF", prefix: "🇨🇭", label: "CHF CHF" },
  { value: "CZK", prefix: "🇨🇿", label: "CZK CZK" },
  { value: "DKK", prefix: "🇩🇰", label: "DKK DKK" },
  { value: "HKD", prefix: "🇭🇰", label: "HKD HK$" },
  { value: "HUF", prefix: "🇭🇺", label: "HUF HUF" },
  { value: "JPY", prefix: "🇯🇵", label: "JPY ¥" },
  { value: "NOK", prefix: "🇳🇴", label: "NOK NOK" },
  { value: "NZD", prefix: "🇳🇿", label: "NZD NZ$" },
  { value: "PLN", prefix: "🇵🇱", label: "PLN PLN" },
  { value: "RON", prefix: "🇷🇴", label: "RON RON" },
  { value: "SEK", prefix: "🇸🇪", label: "SEK SEK" },
  { value: "SGD", prefix: "🇸🇬", label: "SGD SG$" },
  { value: "ZAR", prefix: "🇿🇦", label: "ZAR ZAR" },
] as const;

export type WorkspaceRegion = {
  locale: WorkspaceLocale;
  dateFormat: (typeof dateFormats)[number]["value"];
  timeZone: string;
  weekStart: "monday" | "sunday";
  currency: (typeof storeCurrencies)[number]["value"];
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

function validTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || !value) return false;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export type RegionIssue = "read" | "damaged";
export type RegionSnapshot = { preferences: WorkspaceRegion; issue?: RegionIssue };
const regionChanged = "usebydev:region-changed";

export function readWorkspaceRegion(): RegionSnapshot {
  if (typeof window === "undefined") return { preferences: defaultWorkspaceRegion };
  const defaults = {
    ...defaultWorkspaceRegion,
    timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone || defaultWorkspaceRegion.timeZone,
  };
  let raw: string | null;
  let legacy: string | null;
  try {
    raw = window.localStorage.getItem(storageKey);
    legacy = window.localStorage.getItem(legacyDateKey);
  } catch {
    return { preferences: defaults, issue: "read" };
  }

  const migrated = legacy === "en-US" ? "mdy" : legacy === "en-CA" ? "ymd" : defaults.dateFormat;
  if (raw === null) return { preferences: { ...defaults, dateFormat: migrated } };
  try {
    const stored = JSON.parse(raw) as Partial<WorkspaceRegion>;
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
      return { preferences: defaults, issue: "damaged" };
    }
    return { preferences: {
      dateFormat: stored.dateFormat && dateFormats.some(({ value }) => value === stored.dateFormat)
        ? stored.dateFormat : migrated,
      locale: readLocale(stored.locale),
      timeZone: validTimeZone(stored.timeZone) ? stored.timeZone : defaults.timeZone,
      weekStart: stored.weekStart === "sunday" ? "sunday" : defaults.weekStart,
      currency: storeCurrencies.find(({ value }) => value === stored.currency)?.value ?? defaults.currency,
    } };
  } catch {
    return { preferences: defaults, issue: "damaged" };
  }
}

export function loadWorkspaceRegion() {
  return readWorkspaceRegion().preferences;
}

export function watchWorkspaceRegion(refresh: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === null || event.key === storageKey || event.key === legacyDateKey) refresh();
  }
  function onVisible() {
    if (!document.hidden) refresh();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(regionChanged, refresh);
  window.addEventListener("pageshow", refresh);
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(regionChanged, refresh);
    window.removeEventListener("pageshow", refresh);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

export type RegionChange = {
  [K in keyof WorkspaceRegion]: { key: K; value: WorkspaceRegion[K] }
}[keyof WorkspaceRegion];

// Read inside the lock. A stale tab must never submit its entire settings form.
export async function saveRegionChange(change: RegionChange | "reset", signal?: AbortSignal) {
  function commit() {
    if (signal?.aborted) return;
    const { preferences, issue } = readWorkspaceRegion();
    if (change === "reset") {
      // Never reset a record that has been fixed in another tab.
      if (issue !== "damaged") return issue;
    } else {
      if (issue) return issue;
      if (preferences[change.key] === change.value) return;
    }
    const next = change === "reset" ? preferences : { ...preferences, [change.key]: change.value };
    window.localStorage.setItem(storageKey, JSON.stringify(next));
    window.dispatchEvent(new Event(regionChanged));
    return "saved" as const;
  }

  try {
    return window.navigator.locks ? await window.navigator.locks.request(storageKey, commit) : commit();
  } catch {
    return "write" as const;
  }
}

export function weekStartDay(start: WorkspaceRegion["weekStart"]) {
  return start === "sunday" ? 0 : 1;
}

// Calculate calendar days in the chosen zone, then advance dates in UTC to avoid DST gaps.
export function workspaceWeek(now: Date, preferences: WorkspaceRegion) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: preferences.timeZone, year: "numeric", month: "numeric", day: "numeric",
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find(entry => entry.type === type)?.value);
  const start = new Date(Date.UTC(part("year"), part("month") - 1, part("day")));
  start.setUTCDate(start.getUTCDate() - (start.getUTCDay() - weekStartDay(preferences.weekStart) + 7) % 7);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  const format = workspaceDateFormatter({ dateStyle: "short", timeZone: "UTC" }, preferences);
  return format.format(start) + " – " + format.format(end);
}

export function workspaceDateFormatter(
  options: Intl.DateTimeFormatOptions = {},
  preferences = loadWorkspaceRegion(),
): Pick<Intl.DateTimeFormat, "format"> {
  const locale = preferences.locale;
  const timeZone = options.timeZone ?? preferences.timeZone;
  const numericDate = options.year && options.day && (options.month === "numeric" || options.month === "2-digit");
  if (options.dateStyle !== "short" && options.dateStyle !== "medium" && !numericDate) {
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
