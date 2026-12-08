"use client";

import { useRef, useState } from "react";
import { Activity, ArrowDownUp, BrainCircuit, Settings2, Trash2, Type, X } from "lucide-react";
import { sizes, themes } from "../../build/appearance";
import type { useAppearance } from "../../build/appearance";
import type { ChatPreferences } from "../../settings/chat-preferences";
import SettingSwitch from "../../settings/setting-switch";
import { ChatPreferenceSwitch } from "../../settings/workspace-settings";
import { closeAnimatedPanel, useProjectPopover } from "./project-popover";

type Props = ReturnType<typeof useAppearance> & {
  anchor: HTMLButtonElement;
  preferences: ChatPreferences;
  onPreference: (key: keyof ChatPreferences, value: boolean) => void;
  memory: boolean;
  onMemory: (enabled: boolean) => void;
  canClear: boolean;
  onClear: () => string;
  onClose: () => void;
};

export default function ProjectSettings({ anchor, preferences, onPreference, appearance, choose, memory, onMemory, canClear, onClear, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const clearButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const feedbackMessage = useRef<HTMLParagraphElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [feedback, setFeedback] = useState("");
  const chat = { preferences, changePreference: onPreference };
  const fromComposer = anchor.dataset.settingsPlacement === "composer";
  useProjectPopover(dialog, anchor, true, fromComposer ? "composer" : "modal");

  function close() {
    closeAnimatedPanel(dialog.current, onClose);
  }

  function cancelClear() {
    setConfirming(false);
    requestAnimationFrame(() => clearButton.current?.focus());
  }

  return <dialog ref={dialog} id="project-settings-panel" className="project-tool-panel project-settings-panel" data-attached="true" data-placement={fromComposer ? "composer" : undefined} aria-labelledby="project-settings-title" onCancel={(event) => {
    event.preventDefault();
    if (confirming) cancelClear();
    else close();
  }} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <div className="project-tool-card">
      <header><h2 id="project-settings-title"><Settings2 size={17} aria-hidden="true" />Project settings</h2><button type="button" className="icon-button" aria-label="Close settings" onClick={close}><X size={18} aria-hidden="true" /></button></header>
      <div className="project-settings-content">
        <section className="project-settings-group" aria-labelledby="project-chat-settings-title">
          <h3 id="project-chat-settings-title">Chat</h3>
          <SettingSwitch label="Project memory" icon={BrainCircuit} description="Use saved project notes in new plans." checked={memory} onChange={onMemory} />
          <ChatPreferenceSwitch setting="showChecks" {...chat} />
          <ChatPreferenceSwitch setting="enterToSend" {...chat} />
        </section>
        <section className="project-settings-group" aria-labelledby="project-appearance-settings-title">
          <h3 id="project-appearance-settings-title">Appearance</h3>
          <ChatPreferenceSwitch setting="showTimestamps" {...chat} />
          <div className="setting-row project-setting-text-size"><Type size={17} aria-hidden="true" /><span>Text size</span>
            <div className="project-setting-size-options" role="group" aria-label="Text size">{sizes.map(({ label }) => <button type="button" key={label} aria-pressed={appearance.fontSize === label} onClick={() => choose("fontSize", label)}>{label}</button>)}</div>
          </div>
          <SettingSwitch label="Compact density" icon={ArrowDownUp} checked={appearance.density === "Compact"} onChange={(value) => choose("density", value ? "Compact" : "Comfortable")} />
          <SettingSwitch label="Reduce motion" icon={Activity} checked={appearance.motion === "Reduced"} onChange={(value) => choose("motion", value ? "Reduced" : "System")} />
          <div className="project-setting-themes" role="group" aria-label="Theme">
            <h4>Theme</h4>
            <div>{themes.map(({ id, label, icon: Icon }) => <button type="button" key={id} aria-pressed={appearance.theme === id} onClick={() => choose("theme", id)}><Icon size={15} aria-hidden="true" />{label}</button>)}</div>
          </div>
        </section>
        <section className="project-settings-group" aria-labelledby="project-behavior-settings-title">
          <h3 id="project-behavior-settings-title">Behavior</h3>
          <ChatPreferenceSwitch setting="autoScroll" {...chat} />
          <ChatPreferenceSwitch setting="soundEffects" {...chat} />
        </section>
        <footer className="project-settings-clear">
          {confirming ? <div className="project-settings-confirm" role="group" aria-label="Confirm clearing conversation">
            <p>Clear this conversation? A restore point will save the current chat first.</p>
            <div className="project-panel-actions">
              <button ref={cancelButton} type="button" className="secondary" onClick={cancelClear}>Cancel</button>
              <button type="button" className="secondary project-setting-danger" onClick={() => {
                setFeedback(onClear());
                setConfirming(false);
                requestAnimationFrame(() => feedbackMessage.current?.focus());
              }}>Clear chat</button>
            </div>
          </div> : <button ref={clearButton} type="button" className="secondary project-setting-danger" disabled={!canClear} onClick={() => {
            setConfirming(true);
            setFeedback("");
            requestAnimationFrame(() => cancelButton.current?.focus());
          }}><Trash2 size={16} aria-hidden="true" />Clear conversation</button>}
          {feedback && <p ref={feedbackMessage} tabIndex={-1} role="status">{feedback}</p>}
        </footer>
      </div>
    </div>
  </dialog>;
}
