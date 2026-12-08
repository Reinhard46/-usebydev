export const backendOptions = {
  automatic: "No preference",
  node: "Node.js",
  python: "Python / FastAPI",
  workers: "Cloudflare Workers",
} as const;

export type BackendPreference = keyof typeof backendOptions;
export type StackPreferences = { backend: BackendPreference; strictTypeScript: boolean };

export const stackPreferencesKey = "usebydev.stack-preferences";

export function isBackendPreference(value: unknown): value is BackendPreference {
  return typeof value === "string" && Object.hasOwn(backendOptions, value);
}

export function loadStackPreferences(): StackPreferences {
  try {
    const saved = JSON.parse(localStorage.getItem(stackPreferencesKey) ?? "null");
    return {
      backend: isBackendPreference(saved?.backend) ? saved.backend : "automatic",
      strictTypeScript: saved?.strictTypeScript === true,
    };
  } catch {
    return { backend: "automatic", strictTypeScript: false };
  }
}
