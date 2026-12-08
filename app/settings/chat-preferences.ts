import { useEffect, useRef, useState } from "react";

const preferencesKey = "usebydev.project-chat-preferences";

const initialPreferences = {
  showChecks: true,
  enterToSend: true,
  showTimestamps: true,
  autoScroll: true,
  soundEffects: false,
};
export type ChatPreferences = typeof initialPreferences;

export function useProjectChatPreferences() {
  const [preferences, setPreferences] = useState(initialPreferences);
  const sound = useRef<AudioContext>(null);

  useEffect(() => {
    try {
      const stored: Partial<ChatPreferences> = JSON.parse(localStorage.getItem(preferencesKey) ?? "{}");
      const restored = { ...initialPreferences };
      for (const key of Object.keys(restored) as (keyof ChatPreferences)[]) {
        if (typeof stored?.[key] === "boolean") restored[key] = stored[key];
      }
      setPreferences(restored);
    } catch {
      // Use the defaults when storage is unavailable.
    }
    return () => {
      const context = sound.current;
      sound.current = null;
      if (context && context.state !== "closed") void context.close().catch(() => {});
    };
  }, []);

  function changePreference(key: keyof ChatPreferences, value: boolean) {
    const next = { ...preferences, [key]: value };
    setPreferences(next);
    try {
      localStorage.setItem(preferencesKey, JSON.stringify(next));
    } catch {
      // The preference remains active in this workspace session.
    }
  }

  function playReplySound() {
    if (!preferences.soundEffects || typeof AudioContext === "undefined") return;
    try {
      const context = sound.current ??= new AudioContext();
      if (context.state === "suspended") void context.resume().catch(() => {});
      const tone = context.createOscillator();
      const volume = context.createGain();
      const start = context.currentTime;
      tone.frequency.value = 620;
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(0.05, start + 0.02);
      volume.gain.linearRampToValueAtTime(0, start + 0.14);
      tone.connect(volume).connect(context.destination);
      tone.start(start);
      tone.stop(start + 0.16);
    } catch {
      // Chat can still respond when audio output is restricted.
    }
  }

  return { preferences, changePreference, playReplySound };
}
