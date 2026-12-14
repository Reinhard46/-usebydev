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

export type WorkspaceRegion = {
  locale: WorkspaceLocale;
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
      locale: readLocale(stored?.locale),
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
  const locale = preferences.locale;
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
