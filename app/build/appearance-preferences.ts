export const appearanceOptions = {
  theme: ["dark", "light", "midnight", "graphite"],
  font: ["System", "Inter", "Helvetica", "Georgia", "Mono"],
  fontSize: ["Small", "Medium", "Large"],
  density: ["Compact", "Comfortable"],
  motion: ["System", "Reduced"],
};

export type AppearancePreference = keyof typeof appearanceOptions;
export const appearanceDefaults: Record<AppearancePreference, string> = {
  theme: "dark", font: "System", fontSize: "Medium", density: "Comfortable", motion: "System",
};

type Preferences = typeof appearanceDefaults;
export const appearanceKeys = Object.keys(appearanceDefaults) as AppearancePreference[];

export function readAppearance(storage: Pick<Storage, "getItem"> | null, changedKey: string | null = null) {
  const changes: Partial<Preferences> = {};
  for (const key of appearanceKeys) {
    const name = `usebydev.${key}`;
    if (changedKey !== null && changedKey !== name) continue;
    try {
      const value = storage?.getItem(name);
      changes[key] = value && appearanceOptions[key].includes(value) ? value : appearanceDefaults[key];
    } catch {
      changes[key] = appearanceDefaults[key];
    }
  }
  return changes;
}

export function saveAppearance(storage: Pick<Storage, "setItem"> | null, changes: Partial<Preferences>) {
  const failed: AppearancePreference[] = [];
  for (const key of appearanceKeys) {
    const value = changes[key];
    if (value === undefined) continue;
    if (!storage || !appearanceOptions[key].includes(value)) {
      failed.push(key);
      continue;
    }
    try {
      storage.setItem(`usebydev.${key}`, value);
    } catch {
      failed.push(key);
    }
  }
  return failed;
}

// Inline in the document head so the saved appearance is in place before the first paint.
export const restoreAppearanceScript = String.raw`try {
  const path = location.pathname;
  if (path === "/" || path === "/build" || path.startsWith("/settings/") || path.startsWith("/legal/") || /^\/projects\/[^/]+\/?$/.test(path)) {
    for (const [key, values] of Object.entries(${JSON.stringify(appearanceOptions)})) {
      const value = localStorage.getItem("usebydev." + key);
      if (values.includes(value)) document.documentElement.dataset[key] = value;
    }
  }
} catch {}`;
