"use client";

import { useEffect, useMemo, useState } from "react";
import AppSelect from "../ui/app-select";
import {
  dateFormats,
  defaultWorkspaceRegion,
  languageRegions,
  loadWorkspaceRegion,
  saveWorkspaceRegion,
  workspaceDateFormatter,
  type WorkspaceLanguage,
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
const priorityZones = [
  "Europe/London", "Europe/Tirane", "Europe/Berlin", "Europe/Paris",
  "America/New_York", "America/Los_Angeles", "Asia/Dubai", "Asia/Tokyo", "Australia/Sydney",
];

// Some browsers omit Albanian from their display-name data.
const albanianRegions: Record<string, string> = { AL: "Shqipëri", XK: "Kosovë", MK: "Maqedonia e Veriut" };

function languageOptions() {
  const englishLanguages = new Intl.DisplayNames("en", { type: "language" });
  const englishRegions = new Intl.DisplayNames("en", { type: "region" });
  return Object.entries(languageRegions).flatMap(([language, regions]) => {
    const names = new Intl.DisplayNames(language, { type: "region" });
    const native = language === "sq" ? "Shqip" : new Intl.DisplayNames(language, { type: "language" }).of(language) ?? language;
    const name = native[0].toLocaleUpperCase(language) + native.slice(1);
    return regions.map((region) => {
      const value = `${language}-${region}` as WorkspaceRegion["locale"];
      const flag = String.fromCodePoint(...[...region].map((letter) => 0x1f1e6 + letter.charCodeAt(0) - 65));
      const country = language === "sq" ? albanianRegions[region]
        : region === "GB" ? "UK" : region === "US" && language === "en" ? "US" : names.of(region);
      return {
        value,
        label: `${flag}  ${name} (${country})`,
        searchTerms: `${englishLanguages.of(language)} ${englishRegions.of(region)}`,
      };
    });
  });
}

// Keep the browser's zone IDs for formatting and search, even when it returns older spellings.
const zoneDisplayNames: Record<string, string> = {
  "Europe/Tirane": "Europe/Tirana",
  "Europe/Kiev": "Europe/Kyiv",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Rangoon": "Asia/Yangon",
  "America/Godthab": "America/Nuuk",
};

function timeZoneOptions(selected: string, now: Date) {
  const zones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  const options = new Set([selected, ...priorityZones, "UTC", ...zones]);
  return [...options].map((value) => {
    const offset = new Intl.DateTimeFormat("en-GB", { timeZone: value, timeZoneName: "shortOffset" })
      .formatToParts(now).find((part) => part.type === "timeZoneName")?.value;
    const city = zoneDisplayNames[value] ?? value;
    return { value, label: offset ? `${city} (${offset})` : city };
  });
}

function preferencePreview(key: keyof WorkspaceRegion, preferences: WorkspaceRegion) {
  if (key === "currency") {
    return new Intl.NumberFormat(preferences.locale, { style: "currency", currency: preferences.currency }).format(49.99);
  }
  if (key === "dateFormat" || key === "timeZone" || key === "locale") {
    return workspaceDateFormatter({ dateStyle: "short", timeStyle: "short" }, preferences).format(new Date());
  }
  return "";
}

export default function RegionSettings() {
  const [preferences, setPreferences] = useState(defaultWorkspaceRegion);
  const [now, setNow] = useState<Date | null>(null);
  const [status, setStatus] = useState<"saved" | "error" | null>(null);
  const [preview, setPreview] = useState("");
  const { locale, timeZone } = preferences;
  const language = locale.split("-")[0] as WorkspaceLanguage;
  const copy = regionSettingsCopy[locale === "zh-TW" || locale === "zh-HK" ? "zhHant" : language];
  const languages = useMemo(languageOptions, []);
  const zones = useMemo(() => now ? timeZoneOptions(timeZone, now) : [{ value: timeZone, label: timeZone }], [timeZone, now]);
  const city = (zoneDisplayNames[timeZone] ?? timeZone).split("/").at(-1)?.replaceAll("_", " ");

  useEffect(() => {
    setPreferences(loadWorkspaceRegion());
    setNow(new Date());
    // Refresh offsets if the page stays open across a daylight saving change.
    const timer = window.setInterval(() => setNow(new Date()), 15 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (status !== "saved") return;
    const timer = window.setTimeout(() => {
      setStatus(null);
      setPreview("");
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [status, preferences]);

  function update<Key extends keyof WorkspaceRegion>(key: Key, value: WorkspaceRegion[Key]) {
    if (preferences[key] === value) return;
    const next = { ...preferences, [key]: value };
    if (saveWorkspaceRegion(next)) {
      setPreferences(next);
      setPreview(preferencePreview(key, next));
      setStatus("saved");
    } else {
      setPreview("");
      setStatus("error");
    }
  }

  return (
    <main lang={locale} dir={language === "ar" ? "rtl" : "ltr"} className="appearance-page settings-detail-page workspace-settings-page workspace-detail-page region-page" aria-labelledby="workspace-detail-title">
      <header className="appearance-heading">
        <h1 id="workspace-detail-title">{copy.title}</h1>
        <p>{copy.description}</p>
      </header>
      <section className="appearance-card region-card" aria-labelledby="region-language-heading">
        <h2 id="region-language-heading">{copy.language}</h2>
        <p>{copy.languageHelp}</p>
        <div className="region-language-control">
          <AppSelect
            id="region-language" label={copy.language} value={locale} options={languages}
            searchPlaceholder={copy.searchLanguages} emptyMessage={copy.noOptions} menuMaxHeight={324}
            onChange={(value) => update("locale", value)}
            disabled={!now} withinWorkspace
          />
        </div>
        <p className="region-language-note">{languages.length} {copy.languageNote}</p>
      </section>
      <section className="appearance-card region-card" aria-labelledby="region-time-heading">
        <h2 id="region-time-heading">{copy.time}</h2>
        <p>{copy.timeHelp}</p>
        <div className="region-rows">
          <div className="region-row">
            <div>
              <label htmlFor="region-time-zone">{copy.timezone}</label>
              <p>{copy.preferredZone} · <bdi>{city}</bdi></p>
            </div>
            <div className="region-select">
              <AppSelect
                id="region-time-zone" label={copy.timezone} value={timeZone}
                options={zones} menuMaxHeight={364}
                onChange={(value) => update("timeZone", value)}
                disabled={!now} searchPlaceholder={copy.searchTimezones} emptyMessage={copy.noOptions} withinWorkspace
              />
            </div>
          </div>
          <div className="region-row">
            <span>{copy.dateFormat}</span>
            <div className="region-segments" dir="ltr" role="group" aria-label={copy.dateFormat}>
              {dateFormats.map(({ value, label }) => (
                <button key={value} type="button" disabled={!now} aria-pressed={preferences.dateFormat === value}
                  onClick={() => update("dateFormat", value)}>{label}</button>
              ))}
            </div>
          </div>
          <div className="region-row">
            <span>{copy.weekStart}</span>
            <div className="region-segments" role="group" aria-label={copy.weekStart}>
              {weekStarts.map((value) => (
                <button key={value} type="button" disabled={!now} aria-pressed={preferences.weekStart === value}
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
            <label htmlFor="region-currency">{copy.storeCurrency}</label>
            <div className="region-select region-currency-select">
              <AppSelect
                id="region-currency" label={copy.storeCurrency} value={preferences.currency} options={[...currencies]}
                onChange={(value) => update("currency", value)}
                disabled={!now} withinWorkspace
              />
            </div>
          </div>
        </div>
      </section>
      <p className="region-status" role="status">{status && <span>{copy[status]}</span>} {preview && <span>{copy.preview} · <bdi>{preview}</bdi></span>}</p>
    </main>
  );
}
