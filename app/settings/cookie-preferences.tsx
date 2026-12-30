"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import NotificationSwitchToast from "./notification-switch-toast";
import type { PreferenceConfirmation } from "./notification-switch-toast";
import { useSettingsTarget } from "./use-settings-target";
import SettingSwitch from "./setting-switch";
import { workspaceDateFormatter } from "./workspace-region";

const preferenceKey = "usebydev.cookie-preferences";
const reviewPeriod = 180 * 24 * 60 * 60 * 1000;
const policyVersion = 1;
const categories = [
  { key: "functional", label: "Functional", description: "Save whether optional cookies can remember workspace choices." },
  { key: "analytics", label: "Analytics", description: "Save whether optional cookies can measure how the workspace is used." },
  { key: "marketing", label: "Marketing", description: "Save whether optional cookies can be used for marketing and measurement." },
  { key: "doNotShare", label: "Do not sell or share my personal information", description: "Record your opt-out in this browser. This also turns off the marketing preference." },
] as const;
type Category = (typeof categories)[number];
type Choices = Record<Category["key"], boolean>;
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

function effectiveChoices(choices: Choices, gpc: boolean): Choices {
  const doNotShare = choices.doNotShare || gpc;
  return { ...choices, doNotShare, marketing: choices.marketing && !doNotShare };
}

export default function CookiePreferences({ standalone = false }: { standalone?: boolean }) {
  const [record, setRecord] = useState<CookieRecord>();
  const [gpc, setGpc] = useState(false);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(standalone);
  const [draft, setDraft] = useState<Partial<Choices>>({});
  const [saveStatus, setSaveStatus] = useState<"saved" | "rejected" | "failed">();
  const [confirmation, setConfirmation] = useState<PreferenceConfirmation>();
  useSettingsTarget("cookies", ready && !standalone, setOpen);
  const manage = useRef<HTMLButtonElement>(null);
  const nextConfirmation = useRef(0);
  const dismissConfirmation = useCallback((id: number) => {
    setConfirmation((item) => item?.id === id ? undefined : item);
  }, []);

  useLayoutEffect(() => {
    setRecord(readRecord());
    setGpc((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true);
    setReady(true);
    function sync(event: StorageEvent) {
      if (event.key === preferenceKey || event.key === null) {
        setRecord(readRecord());
        setSaveStatus(undefined);
        setConfirmation(undefined);
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  const expiresAt = record && record.recordedAt + reviewPeriod;
  const expired = expiresAt !== undefined && expiresAt <= Date.now();
  const saved = {
    ...(record && !expired ? record.choices : defaults),
    doNotShare: record?.choices.doNotShare ?? false,
  };
  const choices = { ...saved, ...draft };
  const effective = effectiveChoices(choices, gpc);
  const summary = effectiveChoices(saved, gpc);
  const dirty = categories.some(({ key }) => choices[key] !== saved[key]);
  const date = workspaceDateFormatter({ dateStyle: "short", timeStyle: "medium" });
  const reviewDate = workspaceDateFormatter({ dateStyle: "short" });
  const savedDate = record && expiresAt !== undefined && !expired
    ? `Recorded ${date.format(record.recordedAt)} · Review after ${reviewDate.format(expiresAt)}`
    : "Save your choices to record them in this browser.";

  function close() {
    setOpen(false);
    setConfirmation(undefined);
    manage.current?.focus();
  }

  function change({ key, label }: Category, checked: boolean, trigger: HTMLInputElement) {
    const marketingTurnedOff = key === "doNotShare" && checked && effective.marketing;
    setDraft({ ...draft, [key]: checked, ...(marketingTurnedOff ? { marketing: false } : {}) });
    setConfirmation({
      id: ++nextConfirmation.current,
      label: key === "doNotShare" ? "Sale and sharing opt-out" : label,
      message: checked ? "Turned on" : "Turned off",
      trigger,
    });
    setSaveStatus(undefined);
  }

  function save(optional?: boolean) {
    const requested = optional === undefined ? choices : {
      ...choices, functional: optional, analytics: optional, marketing: optional,
    };
    const next = {
      choices: { ...requested, marketing: requested.marketing && !effective.doNotShare },
      recordedAt: Date.now(),
      version: policyVersion,
    };
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(next));
      setRecord(next);
      setConfirmation(undefined);
      setDraft({});
      setSaveStatus(optional === false ? "rejected" : "saved");
    } catch {
      setSaveStatus("failed");
    }
  }

  return <>
    {!standalone && <div className="privacy-row" id="cookie-preferences">
      <div>
        <h3>Cookie preferences</h3>
        <p>Choose which optional cookies to allow in this browser.</p>
      </div>
      <button ref={manage} type="button" className="secondary" aria-expanded={open} aria-controls="privacy-cookie-panel"
        onClick={() => open ? close() : setOpen(true)}>Manage cookies</button>
    </div>}
    {!open && <div className="privacy-cookie-summary">
      <ul aria-label="Saved cookie preferences">
        {categories.map(({ key, label }) => <li key={key} data-enabled={summary[key]}>
          {key === "doNotShare" ? "Do not sell/share" : label}: {summary[key] ? "On" : "Off"}
        </li>)}
      </ul>
      <p className="privacy-cookie-date">{dirty ? "You have unsaved changes." : savedDate}</p>
    </div>}
    <section id="privacy-cookie-panel" className="privacy-cookie-panel" aria-labelledby="privacy-cookie-title" hidden={!open}
      onKeyDown={(event) => {
        if (standalone || event.key !== "Escape") return;
        event.stopPropagation();
        close();
      }}>
      <h3 id="privacy-cookie-title" className={standalone ? "sr-only" : undefined}>Cookie preferences</h3>
      <p>Changes take effect when you save.</p>
      <div className="privacy-cookie-essential">
        <div>
          <h4>Essential</h4>
          <p>Keeps you signed in, helps protect your account, and remembers your cookie choices.</p>
        </div>
        <span>Always on</span>
      </div>
      {categories.map((category) => <SettingSwitch key={category.key}
        label={category.label} description={category.description} checked={effective[category.key]}
        onChange={ready && !(category.key === "doNotShare" && gpc) && !(category.key === "marketing" && effective.doNotShare)
          ? (checked, input) => change(category, checked, input)
          : undefined} />)}
      {gpc && <p>Your browser’s Global Privacy Control signal keeps the opt-out on and marketing off.</p>}
      <p className="privacy-cookie-date">{savedDate}</p>
      <p className="privacy-cookie-feedback" role={saveStatus === "failed" ? "alert" : "status"}>
        {saveStatus === "failed" ? "This browser could not save your cookie preferences."
          : dirty ? "You have unsaved changes."
          : saveStatus === "rejected" ? "Non-essential cookies rejected."
          : saveStatus === "saved" ? "Cookie preferences saved." : null}
      </p>
      <div className="privacy-cookie-actions">
        <button className="secondary" type="button" disabled={!ready} onClick={() => save(false)}>Reject non-essential</button>
        <button className="secondary" type="button" disabled={!ready} onClick={() => save(true)}>Accept all</button>
        <button className="secondary" type="button" disabled={!ready} onClick={() => save()}>Save preferences</button>
      </div>
      {!standalone && <ul className="notification-switch-toasts privacy-cookie-toasts" aria-label="Cookie preference updates"
        aria-live="polite" aria-relevant="additions">
        {confirmation && <NotificationSwitchToast key={confirmation.id} confirmation={confirmation}
          onDismiss={dismissConfirmation} />}
      </ul>}
    </section>
  </>;
}
