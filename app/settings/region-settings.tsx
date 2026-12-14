"use client";

import { useEffect, useState } from "react";
import AppSelect from "../ui/app-select";
import {
  dateFormats,
  defaultWorkspaceRegion,
  loadWorkspaceRegion,
  saveWorkspaceRegion,
  workspaceDateFormatter,
  type WorkspaceRegion,
} from "./workspace-region";
import "./region-settings.css";

const languages = [{ value: "en-GB", label: "🇬🇧  English (UK)" }] as const;
const currencies = [
  { value: "GBP", label: "🇬🇧  GBP £" },
  { value: "EUR", label: "🇪🇺  EUR €" },
  { value: "USD", label: "🇺🇸  USD $" },
  { value: "CAD", label: "🇨🇦  CAD $" },
  { value: "AUD", label: "🇦🇺  AUD $" },
  { value: "JPY", label: "🇯🇵  JPY ¥" },
] as const;
const weekStarts = [
  { value: "monday", label: "Monday" },
  { value: "sunday", label: "Sunday" },
] as const;
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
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
  const [status, setStatus] = useState("");

  useEffect(() => {
    setPreferences(loadWorkspaceRegion());
    setReady(true);
  }, []);

  function update<Key extends keyof WorkspaceRegion>(key: Key, value: WorkspaceRegion[Key]) {
    if (preferences[key] === value) return;
    const next = { ...preferences, [key]: value };
    if (saveWorkspaceRegion(next)) {
      setPreferences(next);
      setStatus("Preferences saved.");
    } else {
      setStatus("Couldn’t save preferences in this browser.");
    }
  }

  const datePreview = workspaceDateFormatter({ dateStyle: "short", timeStyle: "short" }, preferences).format(previewDate);
  const currencyPreview = new Intl.NumberFormat("en-GB", { style: "currency", currency: preferences.currency }).format(49.99);
  const weekPreview = preferences.weekStart === "monday" ? weekdays : ["Sun", ...weekdays.slice(0, -1)];

  return (
    <>
      <section className="appearance-card region-card" aria-labelledby="region-language-heading">
        <h2 id="region-language-heading">Interface language</h2>
        <p>Usebydev is currently available in English (UK).</p>
        <div className="region-language-control">
          <AppSelect label="Interface language" value="en-GB" options={[...languages]} onChange={() => {}} disabled withinWorkspace />
        </div>
      </section>
      <section className="appearance-card region-card" aria-labelledby="region-time-heading">
        <h2 id="region-time-heading">Time &amp; dates</h2>
        <p>Choose how workspace timestamps are displayed. Your preferences are saved in this browser.</p>
        <div className="region-rows">
          <div className="region-row">
            <div>
              <label htmlFor="region-time-zone">Timezone</label>
              <p>Preview · {datePreview}</p>
            </div>
            <div className="region-select">
              <AppSelect
                id="region-time-zone" label="Timezone" value={preferences.timeZone}
                options={timeZoneOptions(preferences.timeZone)}
                onChange={(value) => update("timeZone", value)}
                disabled={!ready} searchPlaceholder="Search timezones" withinWorkspace
              />
            </div>
          </div>
          <div className="region-row">
            <span>Date format</span>
            <div className="region-segments" role="group" aria-label="Date format">
              {dateFormats.map(({ value, label }) => (
                <button key={value} type="button" disabled={!ready} aria-pressed={preferences.dateFormat === value}
                  onClick={() => update("dateFormat", value)}>{label}</button>
              ))}
            </div>
          </div>
          <div className="region-row">
            <div>
              <span>First day of the week</span>
              <p>Preview · {weekPreview.join(" · ")}</p>
            </div>
            <div className="region-segments" role="group" aria-label="First day of the week">
              {weekStarts.map(({ value, label }) => (
                <button key={value} type="button" disabled={!ready} aria-pressed={preferences.weekStart === value}
                  onClick={() => update("weekStart", value)}>{label}</button>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section className="appearance-card region-card" aria-labelledby="region-currency-heading">
        <h2 id="region-currency-heading">Currency display</h2>
        <p>Choose your preferred currency for display.</p>
        <div className="region-rows">
          <div className="region-row">
            <div>
              <label htmlFor="region-currency">Store currency</label>
              <p>Preview · {currencyPreview}</p>
            </div>
            <div className="region-select region-currency-select">
              <AppSelect
                id="region-currency" label="Store currency" value={preferences.currency} options={[...currencies]}
                onChange={(value) => update("currency", value)}
                disabled={!ready} withinWorkspace
              />
            </div>
          </div>
        </div>
      </section>
      <p className="region-status" role="status">{status}</p>
    </>
  );
}
