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

// Inline in the document head so the saved appearance is in place before the first paint.
export const restoreAppearanceScript = String.raw`try {
  const path = location.pathname;
  if (path === "/" || path === "/build" || path.startsWith("/settings/") || /^\/projects\/[^/]+\/?$/.test(path)) {
    for (const [key, values] of Object.entries(${JSON.stringify(appearanceOptions)})) {
      const value = localStorage.getItem("usebydev." + key);
      if (values.includes(value)) document.documentElement.dataset[key] = value;
    }
  }
} catch {}`;
