export const workspaceDateFormats = {
  "": "Browser default",
  "en-GB": "United Kingdom",
  "en-US": "United States",
  "en-CA": "Canada",
  "en-AU": "Australia",
} as const;

export type WorkspaceDateFormat = keyof typeof workspaceDateFormats;
export const workspaceDateFormatKey = "usebydev.date-format.v1";

export function loadWorkspaceDateFormat(): WorkspaceDateFormat {
  if (typeof window === "undefined") return "";
  try {
    const value = localStorage.getItem(workspaceDateFormatKey) ?? "";
    return Object.hasOwn(workspaceDateFormats, value) ? value as WorkspaceDateFormat : "";
  } catch {
    return "";
  }
}

export function workspaceDateFormatter(options: Intl.DateTimeFormatOptions, format = loadWorkspaceDateFormat()) {
  return new Intl.DateTimeFormat(format || undefined, options);
}
