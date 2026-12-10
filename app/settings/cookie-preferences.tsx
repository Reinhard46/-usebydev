"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import NotificationSwitchToast from "./notification-switch-toast";
import type { PreferenceConfirmation } from "./notification-switch-toast";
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

export default function CookiePreferences() {
  const [record, setRecord] = useState<CookieRecord>();
  const [gpc, setGpc] = useState(false);
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<Partial<Choices>>({});
  const [saveError, setSaveError] = useState(false);
  const [confirmations, setConfirmations] = useState<PreferenceConfirmation[]>([]);
  const nextConfirmation = useRef(0);
  const dismissConfirmation = useCallback((id: number) => {
    setConfirmations((items) => items.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    setRecord(readRecord());
    setGpc((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true);
    setReady(true);
    function sync(event: StorageEvent) {
      if (event.key === preferenceKey || event.key === null) setRecord(readRecord());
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
  const optedOut = choices.doNotShare || gpc;
  const effective = { ...choices, marketing: choices.marketing && !optedOut, doNotShare: optedOut };
  const dirty = categories.some(({ key }) => choices[key] !== saved[key]);
  const date = workspaceDateFormatter({ dateStyle: "short", timeStyle: "medium" });
  const reviewDate = workspaceDateFormatter({ dateStyle: "short" });

  function change({ key, label }: Category, checked: boolean, trigger: HTMLInputElement) {
    const marketingTurnedOff = key === "doNotShare" && checked && effective.marketing;
    setDraft({ ...draft, [key]: checked, ...(marketingTurnedOff ? { marketing: false } : {}) });
    const messages = [
      `${key === "doNotShare" ? "Sale and sharing opt-out" : label} turned ${checked ? "on" : "off"} · Save to apply`,
      ...(marketingTurnedOff ? ["Marketing turned off · Save to apply"] : []),
    ];
    const feedback = messages.map((message) => ({ id: ++nextConfirmation.current, message, trigger }));
    setConfirmations((items) => [...items, ...feedback].slice(-3));
    setSaveError(false);
  }

  function save(trigger: HTMLButtonElement, optional?: boolean) {
    const requested = optional === undefined ? choices : {
      ...choices, functional: optional, analytics: optional, marketing: optional,
    };
    const next = {
      choices: { ...requested, marketing: requested.marketing && !optedOut },
      recordedAt: Date.now(),
      version: policyVersion,
    };
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(next));
      setRecord(next);
      setDraft({});
      setSaveError(false);
      const message = optional === false ? "Non-essential cookies rejected" : "Cookie preferences saved";
      setConfirmations([{ id: ++nextConfirmation.current, message, trigger }]);
    } catch {
      setSaveError(true);
    }
  }

  return <section className="privacy-cookie-panel" aria-labelledby="privacy-cookie-title">
    <h3 id="privacy-cookie-title">Cookie preferences</h3>
    <p>Choose which optional cookies to allow in this browser. Changes take effect when you save.</p>
    <div className="privacy-cookie-essential">
      <div>
        <h4>Essential</h4>
        <p>Keeps you signed in, helps protect your account, and remembers your cookie choices.</p>
      </div>
      <span>Always on</span>
    </div>
    {categories.map((category) => <SettingSwitch key={category.key}
      label={category.label} description={category.description} checked={effective[category.key]}
      onChange={ready && !(category.key === "doNotShare" && gpc) && !(category.key === "marketing" && optedOut)
        ? (checked, input) => change(category, checked, input)
        : undefined} />)}
    {gpc && <p>Your browser’s Global Privacy Control signal keeps the opt-out on and marketing off.</p>}
    <p className="privacy-cookie-date">{dirty
      ? "You have unsaved changes."
      : record && expiresAt !== undefined && !expired
        ? `Recorded ${date.format(record.recordedAt)} · Review after ${reviewDate.format(expiresAt)}`
        : "Save your choices to record them in this browser."}</p>
    <div className="privacy-cookie-actions">
      <button className="secondary" type="button" disabled={!ready} onClick={(event) => save(event.currentTarget, false)}>Reject non-essential</button>
      <button className="secondary" type="button" disabled={!ready} onClick={(event) => save(event.currentTarget, true)}>Accept all</button>
      <button className="secondary" type="button" disabled={!ready} onClick={(event) => save(event.currentTarget)}>Save preferences</button>
    </div>
    {saveError && <p role="alert">This browser could not save your cookie preferences.</p>}
    <ul className="notification-switch-toasts" aria-label="Cookie preference updates" aria-live="polite" aria-relevant="additions">
      {confirmations.map((confirmation) => <NotificationSwitchToast key={confirmation.id} confirmation={confirmation} onDismiss={dismissConfirmation} />)}
    </ul>
  </section>;
}
