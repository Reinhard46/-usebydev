"use client";

import { useLayoutEffect, useState } from "react";
import { Folder, Moon, MoonStar, Square, Sun } from "lucide-react";
import { appearanceDefaults, appearanceOptions } from "./appearance-preferences";
import type { AppearancePreference } from "./appearance-preferences";

export const themes = [
  { id: "dark", label: "Dark", icon: Moon },
  { id: "light", label: "Light", icon: Sun },
  { id: "midnight", label: "Midnight", icon: MoonStar },
  { id: "graphite", label: "Graphite", icon: Square },
];

const { font: fonts, density: densityOptions, motion: motionOptions } = appearanceOptions;
export const sizes = [{ label: "Small", scale: 0.92 }, { label: "Medium", scale: 1 }, { label: "Large", scale: 1.12 }];

function applyPreference(key: AppearancePreference, value: string) {
  document.documentElement.dataset[key] = value;
}

export function useAppearance() {
  const [appearance, setAppearance] = useState(appearanceDefaults);

  useLayoutEffect(() => {
    const restored = { ...appearanceDefaults };
    for (const key of Object.keys(appearanceDefaults) as AppearancePreference[]) {
      try {
        const value = localStorage.getItem(`usebydev.${key}`);
        if (value && appearanceOptions[key].includes(value)) restored[key] = value;
      } catch {
        // Use the default when browser storage is unavailable.
      }
      applyPreference(key, restored[key]);
    }
    setAppearance(restored);
  }, []);

  function choose(key: AppearancePreference, value: string) {
    applyPreference(key, value);
    setAppearance((previous) => ({ ...previous, [key]: value }));
    try {
      localStorage.setItem(`usebydev.${key}`, value);
    } catch {
      // The selection still applies for this session.
    }
  }

  return { appearance, choose };
}

function Choices({ label, items, value, choose }: { label: string; items: string[]; value: string; choose: (value: string) => void }) {
  return <fieldset className="appearance-choices">
    <legend className="sr-only">{label}</legend>
    {items.map((item) => <label key={item}><input className="sr-only" type="radio" name={label} checked={value === item} onChange={() => choose(item)} /><span>{item}</span></label>)}
  </fieldset>;
}

const sample = "The quick brown fox jumps over the lazy dog";

export default function Appearance({ appearance, choose }: ReturnType<typeof useAppearance>) {
  return <main className="appearance-page appearance-settings">
    <header className="appearance-heading"><h1>Appearance</h1><p>Customize how usebydev.com looks and feels.</p></header>
    <section className="appearance-card" aria-labelledby="theme-title">
      <h2 id="theme-title">Theme</h2><p>Choose a palette for the entire workspace.</p>
      <fieldset className="theme-grid">
        <legend className="sr-only">Workspace theme</legend>
        {themes.map(({ id, label, icon: Icon }) => <label className="theme-option" key={id}>
          <input className="sr-only" type="radio" name="theme" checked={appearance.theme === id} onChange={() => choose("theme", id)} />
          <Icon size={18} aria-hidden="true" />{label}
        </label>)}
      </fieldset>
    </section>
    <section className="appearance-card" aria-labelledby="font-title">
      <div className="appearance-row"><div><h2 id="font-title">Font family</h2><p>Change the typeface used across the interface.</p></div>
        <Choices label="Font family" items={fonts} value={appearance.font} choose={(value) => choose("font", value)} />
      </div>
      <div className="appearance-preview font-preview">
        {fonts.map((font) => <div key={font} data-font={font} aria-hidden={appearance.font !== font}>
          <strong>{sample}</strong>
          <p>Build websites and apps from your project brief.</p>
          <p>ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789</p>
        </div>)}
      </div>
    </section>
    <section className="appearance-card" aria-labelledby="size-title">
      <div className="appearance-row"><div><h2 id="size-title">Font size</h2><p>Set the text size across the workspace.</p></div>
        <Choices label="Font size" items={sizes.map(({ label }) => label)} value={appearance.fontSize} choose={(value) => choose("fontSize", value)} />
      </div>
      <div className="size-previews">
        {sizes.map(({ label, scale }) => <button key={label} type="button" aria-pressed={appearance.fontSize === label} onClick={() => choose("fontSize", label)}>
          <strong>{label} <span>· {scale.toFixed(2)}×</span></strong><span style={{ fontSize: `${scale * 100}%` }}>{sample}</span>
        </button>)}
      </div>
    </section>
    <section className="appearance-card" aria-labelledby="density-title">
      <div className="appearance-row"><div><h2 id="density-title">Density</h2><p>Adjust spacing in navigation and workspace controls.</p></div>
        <Choices label="Density" items={densityOptions} value={appearance.density} choose={(value) => choose("density", value)} />
      </div>
      <div className="density-preview-frame">
        <div className="appearance-preview density-preview"><Folder size={17} aria-hidden="true" /><span>Project name</span><span>Website</span></div>
      </div>
    </section>
    <section className="appearance-card" aria-labelledby="motion-title">
      <div className="appearance-row"><div><h2 id="motion-title">Motion</h2><p>Follow your device preference or reduce interface motion.</p></div>
        <Choices label="Motion" items={motionOptions} value={appearance.motion} choose={(value) => choose("motion", value)} />
      </div>
    </section>
  </main>;
}
