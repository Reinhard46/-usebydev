"use client";

import { useEffect, useState } from "react";
import AppSelect from "../ui/app-select";
import {
  dateFormats,
  defaultWorkspaceRegion,
  loadWorkspaceRegion,
  saveWorkspaceRegion,
  workspaceDateFormatter,
  workspaceLanguages,
  type WorkspaceRegion,
} from "./workspace-region";
import { regionSettingsCopy } from "./region-settings-copy";
import "./region-settings.css";

const currencies = [
  { value: "GBP", label: "🇬🇧  GBP £" },
  { value: "EUR", label: "🇪🇺  EUR €" },
  { value: "USD", label: "🇺🇸  USD $" },
  { value: "CAD", label: "🇨🇦  CAD $" },
  { value: "AUD", label: "🇦🇺  AUD $" },
  { value: "JPY", label: "🇯🇵  JPY ¥" },
] as const;
const weekStarts = ["monday", "sunday"] as const;
const previewDate = new Date("2026-06-24T15:30:00Z");

function timeZoneOptions(selected: string) {
  const zones = typeof Intl.supportedValuesOf === "function"
    ? Intl.supportedValuesOf("timeZone")
    : ["Europe/London", "Europe/Paris", "America/New_York", "America/Los_Angeles", "Asia/Tokyo", "Australia/Sydney"];
  return [...new Set(["UTC", selected, ...zones])].map((value) => ({
    value,
    label: value.replaceAll("_", " "),
  }));
}

export default function RegionSettings() {
  const [preferences, setPreferences] = useState(defaultWorkspaceRegion);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<"saved" | "error" | null>(null);
  const copy = regionSettingsCopy[preferences.locale];

  useEffect(() => {
    setPreferences(loadWorkspaceRegion());
    setReady(true);
  }, []);

  function update<Key extends keyof WorkspaceRegion>(key: Key, value: WorkspaceRegion[Key]) {
    if (preferences[key] === value) return;
    const next = { ...preferences, [key]: value };
    if (saveWorkspaceRegion(next)) {
      setPreferences(next);
      setStatus("saved");
    } else {
      setStatus("error");
    }
  }

  const datePreview = workspaceDateFormatter({ dateStyle: "short", timeStyle: "short" }, preferences).format(previewDate);
  const currencyPreview = new Intl.NumberFormat(preferences.locale, { style: "currency", currency: preferences.currency }).format(49.99);
  const weekday = new Intl.DateTimeFormat(preferences.locale, { weekday: "short", timeZone: "UTC" });
  const firstDay = preferences.weekStart === "monday" ? 22 : 21;
  const weekPreview = Array.from({ length: 7 }, (_, index) => weekday.format(Date.UTC(2026, 5, firstDay + index)));

  return (
    <main lang={preferences.locale} className="appearance-page settings-detail-page workspace-settings-page workspace-detail-page region-page" aria-labelledby="workspace-detail-title">
      <header className="appearance-heading">
        <h1 id="workspace-detail-title">{copy.title}</h1>
        <p>{copy.description}</p>
      </header>
      <section className="appearance-card region-card" aria-labelledby="region-language-heading">
        <h2 id="region-language-heading">{copy.language}</h2>
        <p>{copy.languageHelp}</p>
        <div className="region-language-control">
          <AppSelect
            label={copy.language} value={preferences.locale} options={[...workspaceLanguages]}
            onChange={(value) => update("locale", value)}
            disabled={!ready} withinWorkspace
          />
        </div>
      </section>
      <section className="appearance-card region-card" aria-labelledby="region-time-heading">
        <h2 id="region-time-heading">{copy.time}</h2>
        <p>{copy.timeHelp}</p>
        <div className="region-rows">
          <div className="region-row">
            <div>
              <label htmlFor="region-time-zone">{copy.timezone}</label>
              <p>{copy.preview} · {datePreview}</p>
            </div>
            <div className="region-select">
              <AppSelect
                id="region-time-zone" label={copy.timezone} value={preferences.timeZone}
                options={timeZoneOptions(preferences.timeZone)}
                onChange={(value) => update("timeZone", value)}
                disabled={!ready} searchPlaceholder={copy.searchTimezones} emptyMessage={copy.noOptions} withinWorkspace
              />
            </div>
          </div>
          <div className="region-row">
            <span>{copy.dateFormat}</span>
            <div className="region-segments" role="group" aria-label={copy.dateFormat}>
              {dateFormats.map(({ value, label }) => (
                <button key={value} type="button" disabled={!ready} aria-pressed={preferences.dateFormat === value}
                  onClick={() => update("dateFormat", value)}>{label}</button>
              ))}
            </div>
          </div>
          <div className="region-row">
            <div>
              <span>{copy.weekStart}</span>
              <p>{copy.preview} · {weekPreview.join(" · ")}</p>
            </div>
            <div className="region-segments" role="group" aria-label={copy.weekStart}>
              {weekStarts.map((value) => (
                <button key={value} type="button" disabled={!ready} aria-pressed={preferences.weekStart === value}
                  onClick={() => update("weekStart", value)}>{copy[value]}</button>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section className="appearance-card region-card" aria-labelledby="region-currency-heading">
        <h2 id="region-currency-heading">{copy.currency}</h2>
        <p>{copy.currencyHelp}</p>
        <div className="region-rows">
          <div className="region-row">
            <div>
              <label htmlFor="region-currency">{copy.storeCurrency}</label>
              <p>{copy.preview} · {currencyPreview}</p>
            </div>
            <div className="region-select region-currency-select">
              <AppSelect
                id="region-currency" label={copy.storeCurrency} value={preferences.currency} options={[...currencies]}
                onChange={(value) => update("currency", value)}
                disabled={!ready} withinWorkspace
              />
            </div>
          </div>
        </div>
      </section>
      <p className="region-status" role="status">{status && copy[status]}</p>
    </main>
  );
}
