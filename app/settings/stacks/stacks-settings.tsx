"use client";

import { useEffect, useState } from "react";
import { Check, Database, ShieldCheck } from "lucide-react";
import AppSelect from "../../ui/app-select";
import { targets } from "../../build/project-data";
import type { Target } from "../../build/project-data";
import SettingSwitch from "../setting-switch";
import { settingsPageLabels } from "../settings-pages";
import { backendOptions, isBackendPreference, loadStackPreferences, stackPreferencesKey } from "./preferences";
import type { StackPreferences } from "./preferences";
import "../settings-detail.css";
import "./stacks-settings.css";

export type ProjectStackSelection = { target?: Target; select: (target: Target) => boolean };

const stackGroups: { id: string; heading: string; platforms: readonly Target[]; description: string }[] = [
  { id: "web", heading: "Web & desktop", platforms: ["web", "desktop"], description: "Preview and export your website. Desktop build plans use the Tauri preset." },
  { id: "native", heading: "Native mobile", platforms: ["ios", "android"], description: "SwiftUI and Jetpack Compose are the platform-specific planning presets." },
  { id: "cross-platform", heading: "Cross-platform mobile", platforms: ["native"], description: "React Native is the planning preset for a shared iOS and Android app." },
];

export default function StacksSettings({ projectStack }: { projectStack?: ProjectStackSelection }) {
  const [preferences, setPreferences] = useState<StackPreferences>();
  const [backendStatus, setBackendStatus] = useState("");
  const [qualityStatus, setQualityStatus] = useState("");
  const [stackStatus, setStackStatus] = useState("");

  useEffect(() => {
    setPreferences(loadStackPreferences());
    function syncPreferences(event: StorageEvent) {
      if (event.key !== stackPreferencesKey && event.key !== null) return;
      setPreferences(loadStackPreferences());
      setBackendStatus("");
      setQualityStatus("");
    }

    window.addEventListener("storage", syncPreferences);
    return () => window.removeEventListener("storage", syncPreferences);
  }, []);

  function save(patch: Partial<StackPreferences>, showStatus: (status: string) => void) {
    const next = { ...loadStackPreferences(), ...patch };
    try {
      localStorage.setItem(stackPreferencesKey, JSON.stringify(next));
      setPreferences(next);
      showStatus("Saved for new build plans.");
    } catch {
      showStatus("This browser couldn’t save the preference.");
    }
  }

  return <main className="appearance-page settings-detail-page stacks-settings" aria-labelledby="stacks-title">
    <header className="appearance-heading">
      <h1 id="stacks-title">{settingsPageLabels.stacks}</h1>
      <p>Review the platform presets and choose backend and quality defaults for new build plans.</p>
      <span className="settings-detail-feedback" role="status">{stackStatus}</span>
    </header>
    {stackGroups.map((group) => <section key={group.id} className="appearance-card stacks-card" aria-labelledby={`stacks-${group.id}-title`}>
      <h2 id={`stacks-${group.id}-title`}>{group.heading}</h2>
      <ul className="stacks-list">
        {targets.filter(({ id }) => group.platforms.includes(id)).map(({ id, name, stack, icon: Icon }) => <li className="stacks-row" data-platform={id} key={id}>
          <span className="stacks-icon" aria-hidden="true"><Icon size={18} /></span>
          <span className="stacks-row-label"><strong>{name}</strong><small>{id === "web" ? "HTML · CSS · JavaScript" : stack}</small></span>
          <span className="stacks-locked">Fixed stack</span>
          {projectStack && (projectStack.target === id ? <span className="stacks-selected"><Check size={15} aria-hidden="true" />Primary</span>
            : <button type="button" className="secondary" aria-label={`Use ${name} as primary target`} onClick={() => {
              setStackStatus(projectStack.select(id) ? `${name} is now the primary project target.` : `${name} is the primary target for this visit.`);
            }}>Use stack</button>)}
        </li>)}
      </ul>
      <p>{group.description}</p>
    </section>)}
    <section className="appearance-card stacks-card" aria-labelledby="stacks-backend-title">
      <h2 id="stacks-backend-title">Backend</h2>
      <p id="stacks-backend-description">Your preferred runtime for new build plans. A backend named in the brief takes priority.</p>
      <div className="settings-detail-field">
        <div><label htmlFor="preferred-backend">Preferred backend</label><span className="settings-detail-feedback" role="status">{backendStatus}</span></div>
        <div className="settings-detail-select">
          <AppSelect id="preferred-backend" label="Preferred backend" value={preferences?.backend ?? ""} disabled={!preferences}
            describedBy="stacks-backend-description" onChange={(value) => {
              if (isBackendPreference(value)) save({ backend: value }, setBackendStatus);
            }} options={[
              ...(!preferences ? [{ value: "", label: "Loading preference…" }] : []),
              ...Object.entries(backendOptions).map(([value, label]) => ({ value, label })),
            ]} />
        </div>
      </div>
      <h3 className="stacks-subheading">Database</h3>
      <div className="stacks-row stacks-database">
        <span className="stacks-icon" aria-hidden="true"><Database size={18} /></span>
        <span className="stacks-row-label"><strong>VeldronDB</strong><small>Managed per project</small></span>
      </div>
      <p>Open VeldronDB in the project builder to view your project’s connection options.</p>
    </section>
    <section className="appearance-card stacks-card" aria-labelledby="stacks-quality-title">
      <h2 id="stacks-quality-title">Build &amp; quality</h2>
      <SettingSwitch label="TypeScript strict mode" description="Include strict type checking in new TypeScript build plans." icon={ShieldCheck}
        checked={preferences?.strictTypeScript ?? false} onChange={preferences ? (checked) => save({ strictTypeScript: checked }, setQualityStatus) : undefined} />
      <span className="settings-detail-feedback" role="status">{qualityStatus}</span>
    </section>
  </main>;
}
