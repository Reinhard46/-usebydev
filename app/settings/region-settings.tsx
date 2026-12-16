"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import AppSelect from "../ui/app-select";
import {
  dateFormats,
  languageRegions,
  saveRegionChange,
  workspaceWeek,
  type RegionChange,
  storeCurrencies,
  workspaceDateFormatter,
  type WorkspaceLanguage,
  type WorkspaceRegion,
} from "./workspace-region";
import { useWorkspaceRegion } from "./use-workspace-region";
import { regionSettingsCopy } from "./region-settings-copy";
import "./region-settings.css";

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

function timeZoneOptions(now: Date) {
  const zones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  const options = new Set([...priorityZones, "UTC", ...zones]);
  return [...options].map((value) => zoneOption(value, now));
}

function zoneOption(value: string, now: Date) {
  const offset = new Intl.DateTimeFormat("en-GB", { timeZone: value, timeZoneName: "shortOffset" })
    .formatToParts(now).find((part) => part.type === "timeZoneName")?.value;
  const city = zoneDisplayNames[value] ?? value;
  return { value, label: offset ? `${city} (${offset})` : city };
}

function preferencePreview(key: keyof WorkspaceRegion, preferences: WorkspaceRegion) {
  if (key === "currency") {
    return new Intl.NumberFormat(preferences.locale, { style: "currency", currency: preferences.currency }).format(49.99);
  }
  if (key === "dateFormat" || key === "timeZone" || key === "locale") {
    return workspaceDateFormatter({ dateStyle: "short", timeStyle: "short" }, preferences).format(new Date());
  }
  return workspaceWeek(new Date(), preferences);
}

export default function RegionSettings() {
  const { preferences, issue, refresh } = useWorkspaceRegion();
  const [now, setNow] = useState<Date | null>(null);
  const [failed, setFailed] = useState<RegionChange | "reset">();
  const [preview, setPreview] = useState("");
  const { locale, timeZone } = preferences;
  const language = locale.split("-")[0] as WorkspaceLanguage;
  const copy = regionSettingsCopy[locale === "zh-TW" || locale === "zh-HK" ? "zhHant" : language];
  const languages = useMemo(languageOptions, []);
  const allZones = useMemo(() => now ? timeZoneOptions(now) : [], [now]);
  const zones = useMemo(() => {
    if (!now) return [{ value: timeZone, label: timeZone }];
    const selected = allZones.find(({ value }) => value === timeZone) ?? zoneOption(timeZone, now);
    return [selected, ...allZones.filter(({ value }) => value !== timeZone)];
  }, [allZones, timeZone, now]);
  const city = (zoneDisplayNames[timeZone] ?? timeZone).split("/").at(-1)?.replaceAll("_", " ");

  useLayoutEffect(() => {
    setNow(new Date());
    // Refresh offsets if the page stays open across a daylight saving change.
    const timer = window.setInterval(() => setNow(new Date()), 15 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const changeNumber = useRef(0);
  const recovery = useRef<HTMLButtonElement>(null);
  const retryTarget = useRef<keyof WorkspaceRegion | null>(null);
  const pending = useRef(new Map<keyof WorkspaceRegion, AbortController>());
  const week = useMemo(() => now ? workspaceWeek(now, preferences) : "", [now, preferences]);

  async function update(change: RegionChange | "reset") {
    const current = ++changeNumber.current;
    // Discard superseded writes for this field without cancelling edits to other fields.
    const controller = new AbortController();
    if (change !== "reset") {
      pending.current.get(change.key)?.abort();
      pending.current.set(change.key, controller);
    }
    const result = await saveRegionChange(change, controller.signal);
    if (change !== "reset" && pending.current.get(change.key) === controller) pending.current.delete(change.key);
    if (current !== changeNumber.current) return;
    const latest = refresh();
    // A one-off read failure can already be gone by this refresh. The edit still needs a retry.
    if (result === "write" || (result === "read" && !latest.issue)) {
      setFailed(change);
      setPreview("");
      return;
    }
    setFailed(undefined);
    if (!latest.issue && result === "saved" && change !== "reset") {
      setPreview(preferencePreview(change.key, latest.preferences));
    } else setPreview("");
  }

  async function retry() {
    retryTarget.current = failed && failed !== "reset" ? failed.key : "locale";
    if (issue === "damaged") await update("reset");
    else if (issue) {
      refresh();
      setFailed(undefined);
    } else if (failed) await update(failed);
  }

  const disabled = !now || !!issue;
  const error = issue === "read" ? copy.readError
    : issue === "damaged" && failed !== "reset" ? copy.damaged : failed ? copy.error : "";

  // Restore focus only after React has removed Retry. A frame can run before that commit.
  useLayoutEffect(() => {
    const target = retryTarget.current;
    if (error || !target) return;
    retryTarget.current = null;
    if (document.activeElement !== document.body) return;
    const selector = {
      locale: "#region-language", timeZone: "#region-time-zone", currency: "#region-currency",
      dateFormat: '.region-segments[dir="ltr"] [aria-pressed="true"]', weekStart: '.region-week [aria-pressed="true"]',
    }[target];
    document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
  }, [error]);

  // A sticky error must leave the field that failed and its neighbours usable.
  // Measure before paint, so a wrapped message never moves the form or steals focus.
  useLayoutEffect(() => {
    const bar = recovery.current?.parentElement;
    const page = bar?.closest("main");
    if (!error || !bar || !page) return;

    const positionError = () => {
      bar.style.removeProperty("bottom");
      const box = bar.getBoundingClientRect();
      let bottom = box.bottom;
      const controls = page.querySelectorAll(".region-card .app-select, .region-segments");
      for (const control of Array.from(controls).reverse()) {
        const rect = control.getBoundingClientRect();
        if (rect.top < bottom + 4 && rect.bottom > bottom - box.height - 4 && rect.top > box.height + 8) {
          bottom = rect.top - 8;
        }
      }
      if (bottom < box.bottom) bar.style.bottom = `calc(.5rem + ${box.bottom - bottom}px)`;
    };

    positionError();
    const observer = new ResizeObserver(positionError);
    observer.observe(bar);
    window.addEventListener("resize", positionError);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", positionError);
      bar.style.removeProperty("bottom");
    };
  }, [error, failed]);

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
            onChange={(value) => void update({ key: "locale", value })}
            disabled={disabled} withinWorkspace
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
                onChange={(value) => void update({ key: "timeZone", value })}
                disabled={disabled} searchPlaceholder={copy.searchTimezones} emptyMessage={copy.noOptions} withinWorkspace
              />
            </div>
          </div>
          <div className="region-row">
            <span>{copy.dateFormat}</span>
            <div className="region-segments" dir="ltr" role="group" aria-label={copy.dateFormat}>
              {dateFormats.map(({ value, label }) => (
                <button key={value} lang="en" type="button" disabled={disabled} aria-pressed={preferences.dateFormat === value}
                  onClick={() => void update({ key: "dateFormat", value })}>{label}</button>
              ))}
            </div>
          </div>
          <div className="region-row">
            <div>
              <span className="region-week-label">{copy.weekStart}</span>
              <p className="region-week-range"><bdi dir="ltr">{week}</bdi></p>
            </div>
            <div className="region-segments region-week" role="group" aria-label={copy.weekStart}>
              {weekStarts.map((value) => (
                <button key={value} type="button" disabled={disabled} aria-pressed={preferences.weekStart === value}
                  onClick={() => void update({ key: "weekStart", value })}>{copy[value]}</button>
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
                id="region-currency" label={copy.storeCurrency} value={preferences.currency} options={storeCurrencies} menuMaxHeight={408}
                onChange={(value) => void update({ key: "currency", value })}
                disabled={disabled} withinWorkspace
              />
            </div>
          </div>
        </div>
      </section>
      <div className="region-status" data-visible={!!error}>
        <span role="alert">{error}</span>
        {error && <button ref={recovery} type="button" className="secondary" onClick={retry}>
          {issue === "damaged" ? copy.reset : copy.retry}
        </button>}
      </div>
      <p className="sr-only" role="status">{preview && <>{copy.saved} {copy.preview} · <bdi>{preview}</bdi></>}</p>
    </main>
  );
}
