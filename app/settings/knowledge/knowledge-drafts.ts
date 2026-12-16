"use client";

import { useRef, useState } from "react";
import { isProjectKnowledge, type KnowledgeNote } from "../../build/knowledge";

export type Draft = { title: string; text: string };
export const blank = { title: "", text: "" };
export type Edit = { before: KnowledgeNote; draft: Draft };
export type Edits = { active?: string; entries: Edit[] };

function validDraft(value: Draft) {
  return typeof value?.text === "string" && typeof value?.title === "string";
}

export function validEdits(value: Edits) {
  return Array.isArray(value?.entries) && value.entries.every(e => validDraft(e?.draft))
    && isProjectKnowledge({ enabled: true, notes: value.entries.map(e => e.before) });
}

// This hook is mounted inside the keyed account and destination boundaries.
// Keep unsaved text in this tab only. A full browser store must not prevent editing.
const temporary = new Map<string, string>();
export function useTabDraft<T>(key: string | null, initial: T, valid: (value: T) => boolean) {
  const [value, setValue] = useState<T>(() => {
    if (!key || typeof window === "undefined") return initial;
    try {
      const raw = temporary.get(key) ?? sessionStorage.getItem(key);
      if (raw) {
        const saved = JSON.parse(raw);
        if (valid(saved)) return saved;
      }
    } catch { /* Storage can be unavailable. */ }
    return initial;
  });
  const latest = useRef(value);
  function update(next: T) {
    latest.current = next;
    setValue(next);
    if (!key) return;
    const serialized = JSON.stringify(next);
    try {
      if (serialized === JSON.stringify(initial)) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, serialized);
      temporary.delete(key);
    } catch {
      temporary.set(key, serialized);
    }
  }
  return [value, update, latest] as const;
}

export function useAddDraft(scope: string | null, origin: string, destination: string) {
  return useTabDraft(scope && JSON.stringify(["knowledge-add", scope, origin]), { destination, ...blank },
    saved => typeof saved?.destination === "string" && validDraft(saved));
}
