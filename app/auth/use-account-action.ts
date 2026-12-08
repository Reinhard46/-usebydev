"use client";

import { useRef, useState } from "react";

export function useAccountAction() {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function clearFeedback() {
    setError("");
    setNotice("");
  }

  async function run(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    clearFeedback();
    try {
      await action();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The request could not be completed. Try again.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return { run, busy, notice, setNotice, error, clearFeedback };
}

export function requireAccountSuccess(result: { error?: { message?: string } | null }) {
  if (result.error) throw new Error(result.error.message || "The request could not be completed. Try again.");
}
