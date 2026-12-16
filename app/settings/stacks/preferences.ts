export const backendOptions = {
  automatic: "No preference",
  node: "Node.js",
  python: "Python / FastAPI",
  workers: "Cloudflare Workers",
} as const;

export type BackendPreference = keyof typeof backendOptions;
export type StackPreferences = { backend: BackendPreference; strictTypeScript: boolean };

export const stackPreferencesKey = "usebydev.stack-preferences";
export const defaultStack: StackPreferences = { backend: "automatic", strictTypeScript: false };
export const stackKeyFor = (scope: string) => stackPreferencesKey + ".v2." + scope;

export function isBackendPreference(value: unknown): value is BackendPreference {
  return typeof value === "string" && Object.hasOwn(backendOptions, value);
}

export function isStackPreferences(value: unknown): value is StackPreferences {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const { backend, strictTypeScript } = value as Partial<StackPreferences>;
  return isBackendPreference(backend) && typeof strictTypeScript === "boolean";
}

export type PreferenceRead =
  | { state: "empty" | "ready"; value: StackPreferences }
  | { state: "unreadable" | "invalid"; value?: undefined };

export function readPreferences(key: string): PreferenceRead {
  let raw;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return { state: "unreadable" };
  }
  if (raw === null) return { state: "empty", value: defaultStack };
  try {
    const value: unknown = JSON.parse(raw);
    if (isStackPreferences(value)) return { state: "ready", value };
  } catch { /* Keep malformed records intact until the owner chooses to reset them. */ }
  return { state: "invalid" };
}

export function loadStackPreferences(scope: string | null) {
  return scope ? readPreferences(stackKeyFor(scope)).value : undefined;
}

// Never merge a write into guessed values after a failed read.
export function savePreferences(scope: string, patch: Partial<StackPreferences>, reset = false) {
  const key = stackKeyFor(scope);
  const saved = readPreferences(key);
  if (reset ? saved.state !== "invalid" : !saved.value) throw new Error("Check the saved defaults first.");
  const next = { ...(reset ? defaultStack : saved.value), ...patch };
  if (!isStackPreferences(next)) throw new Error("Invalid build preferences.");
  localStorage.setItem(key, JSON.stringify(next));
  return next;
}

const backendName = /\b(?:node(?:[.\s-]?js)?|express(?:\.?js)?|fastify|nest\.?js|python|fastapi|django|flask|cloudflare workers?|deno|bun|(?:ruby on )?rails|ruby|php|laravel|spring boot|asp\.net|\.?net core|go(?:lang)?|java|rust|supabase|firebase)\b/gi;

function specifiesBackend(text: string) {
  if (/\b(?:(?:no|without|avoid|skip|disable|do not use|don’t use|don't use) (?:a |any |the )?(?:back[ -]?end|server(?:[ -]side)?|api)|(?:static|client|front[ -]?end)[ -]only|static (?:web)?site|no server[ -]side code)\b/i.test(text)) return true;
  for (const match of text.matchAll(backendName)) {
    const before = text.slice(Math.max(0, match.index - 50), match.index);
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 45);
    if (/^\s*(?:delivery|shipping|checkout|lessons?|courses?|training|classes|tutorials?|for beginners|to beginners)\b/i.test(after)) continue;
    if (/(?:teach(?:ing)?|learn(?:ing)?|about|tutorials? (?:on|for))\s+$/i.test(before)) continue;
    if (/\b(?:backend|back-end|server|api|runtime|use|uses|using|built (?:in|with)|powered by|avoid|without|no)\s*(?:[:=-]|in|is|with|on|of|for|an?)?\s*$/i.test(before)
      || /^\s*(?:[-:]\s*)?(?:back[ -]?end|api|server|runtime|for (?:the )?(?:api|back[ -]?end|server))\b/i.test(after)) return true;
    if (/^(?:node\.?js|express\.?js|fastify|nest\.?js|fastapi|django|flask|cloudflare workers?|deno|rails|laravel|spring boot|asp\.net|supabase|firebase)$/i.test(match[0])) return true;
    if (!/^(?:go|express|bun|node)$/i.test(match[0]) && /\b(?:with|in|on)\s*$/i.test(before)) return true;
  }
  return false;
}

export function planDefaults(value: unknown, context: string, platforms: string[]) {
  if (!isStackPreferences(value)) return [];
  const items: string[] = [];
  if (value.backend !== "automatic" && !specifiesBackend(context)) {
    items.push("Preferred backend: " + backendOptions[value.backend] + ".");
  }
  const noTypes = /\b(?:(?:without|avoid|skip|no|disable|don['’]t (?:use|enable)|do not (?:use|enable)) (?:any |the )?(?:typescript|ts|strict(?: type(?:script)?)?(?: checking| mode)?)|(?:javascript|js)[ -]only|plain (?:javascript|js)|strict(?: mode)?["']?\s*[:=]\s*false)\b/i.test(context);
  if (value.strictTypeScript && !noTypes && platforms.some(name => ["Website", "Native app", "Desktop"].includes(name))) {
    items.push("Enable TypeScript strict mode and check types before release.");
  }
  return items;
}
