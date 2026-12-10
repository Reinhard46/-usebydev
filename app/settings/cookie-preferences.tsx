"use client";

import { useEffect, useRef, useState } from "react";
import SettingSwitch from "./setting-switch";
import { workspaceDateFormatter } from "./workspace-region";

const preferenceKey = "usebydev.cookie-preferences";
const reviewPeriod = 180 * 24 * 60 * 60 * 1000;
const policyVersion = 1;
const categories = [
  { key: "functional", label: "Functional", description: "Allow optional cookies that remember workspace choices." },
  { key: "analytics", label: "Analytics", description: "Allow optional cookies that measure how the workspace is used." },
  { key: "marketing", label: "Marketing", description: "Allow optional cookies for marketing and measurement." },
  { key: "doNotShare", label: "Do not sell/share", description: "Record your choice to opt out of sale or sharing in this browser." },
] as const;
type Choices = Record<(typeof categories)[number]["key"], boolean>;
type CookieRecord = { choices: Choices; recordedAt: number; version: number };
const defaults: Choices = { functional: false, analytics: false, marketing: false, doNotShare: false };

function readRecord(): CookieRecord | undefined {
  try {
    const raw = localStorage.getItem(preferenceKey);
    if (!raw) return;
    const record = JSON.parse(raw);
    if (record?.version === policyVersion && Number.isFinite(record.recordedAt)
      && record.recordedAt > 0 && record.recordedAt <= Date.now()
      && categories.every(({ key }) => typeof record.choices?.[key] === "boolean")) return record;
  } catch { /* Preference storage may be unavailable in this browser. */ }
}

export default function CookiePreferences() {
  const [record, setRecord] = useState<CookieRecord>();
  const [gpc, setGpc] = useState(false);
  const [draft, setDraft] = useState<Choices>();
  const [feedback, setFeedback] = useState("");
  const manage = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const open = Boolean(draft);

  useEffect(() => {
    setRecord(readRecord());
    setGpc((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true);
    function sync(event: StorageEvent) {
      if (event.key === preferenceKey || event.key === null) setRecord(readRecord());
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  useEffect(() => {
    if (open) heading.current?.focus();
  }, [open]);

  const expiresAt = record && record.recordedAt + reviewPeriod;
  const expired = expiresAt !== undefined && expiresAt <= Date.now();
  const saved = record && !expired ? record.choices : defaults;
  const effective = {
    ...saved,
    marketing: saved.marketing && !gpc && !saved.doNotShare,
    doNotShare: saved.doNotShare || gpc,
  };
  const date = workspaceDateFormatter({ dateStyle: "short", timeStyle: "medium" });
  const reviewDate = workspaceDateFormatter({ dateStyle: "short" });

  function close() {
    setDraft(undefined);
    manage.current?.focus({ preventScroll: true });
  }

  function save() {
    if (!draft) return;
    const next = { choices: draft, recordedAt: Date.now(), version: policyVersion };
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(next));
      setRecord(next);
      close();
      setFeedback("Cookie preferences saved.");
    } catch {
      setFeedback("This browser could not save your cookie preferences.");
    }
  }

  return <>
    <div className="privacy-row">
      <div>
        <h3>Cookie preferences</h3>
        <p>Choose your preferences for optional cookies on this browser. You can revise them here at any time.</p>
      </div>
      <button ref={manage} className="secondary" type="button" aria-expanded={open} aria-controls="privacy-cookie-panel" onClick={() => {
        setFeedback("");
        if (open) close();
        else setDraft(effective);
      }}>Manage cookies</button>
    </div>
    <section id="privacy-cookie-panel" aria-labelledby="privacy-cookie-title" className="privacy-cookie-panel" hidden={!open}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          close();
        }
      }}>
      <h3 id="privacy-cookie-title" tabIndex={-1} ref={heading}>Manage cookies</h3>
      <p>Essential cookies keep sign-in and security working. The choices below apply to optional cookies.</p>
      {gpc && <p>Your browser’s Global Privacy Control signal is active.</p>}
      {draft && categories.map(({ key, label, description }) => <SettingSwitch key={key}
        label={label} description={description} checked={draft[key]}
        onChange={(gpc && key === "doNotShare") || (key === "marketing" && draft.doNotShare) ? undefined : (checked) => {
          setDraft({ ...draft, [key]: checked, ...(key === "doNotShare" && checked ? { marketing: false } : {}) });
        }} />)}
      <div className="privacy-cookie-actions">
        <button className="secondary" type="button" onClick={close}>Cancel</button>
        <button className="secondary privacy-cookie-save" type="button" onClick={save}>Save preferences</button>
      </div>
    </section>
    <div className="privacy-cookie-summary">
      <ul aria-label="Cookie choices">
        {categories.map(({ key, label }) => <li key={key} data-enabled={effective[key]}>{label}: {effective[key] ? "On" : "Off"}</li>)}
      </ul>
      <p className="privacy-cookie-date">{record && expiresAt !== undefined && !expired
        ? `Recorded ${date.format(record.recordedAt)} · Preferences v${record.version} · Review after ${reviewDate.format(expiresAt)}`
        : "Choose your cookie preferences to record them in this browser."}</p>
      {feedback && <p role="status">{feedback}</p>}
    </div>
  </>;
}
