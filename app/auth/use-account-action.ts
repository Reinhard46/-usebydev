"use client";

import { createContext, useContext, useLayoutEffect, useRef, useState } from "react";

export const AccountDialogBusy = createContext<(busy: boolean) => void>(null);

export function useAccountAction() {
  const setDialogBusy = useContext(AccountDialogBusy);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useLayoutEffect(() => {
    if (!busy || !setDialogBusy) return;
    setDialogBusy(true);
    return () => setDialogBusy(false);
  }, [busy, setDialogBusy]);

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

export function requireAccountSuccess(result: { error?: { message?: string; status?: number } | null }) {
  if (result.error?.status === 429) throw new Error("Too many attempts. Please wait a few minutes and try again.");
  if (result.error) throw new Error(result.error.message || "The request could not be completed. Try again.");
}
