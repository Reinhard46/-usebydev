"use client";

import { useEffect, useState } from "react";

export type AccountAvailability = { configured: boolean; mail: boolean; google?: boolean; failed?: boolean };

export function useAccountAvailability(initial?: AccountAvailability) {
  const [availability, setAvailability] = useState(initial);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (initial && !attempt) return;
    const request = new AbortController();
    const failed = { configured: false, mail: false, failed: true };
    const timer = window.setTimeout(() => {
      request.abort();
      setAvailability(failed);
    }, 8000);
    fetch("/api/auth/availability", { signal: request.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Account status unavailable.");
        const data = await response.json();
        if (!request.signal.aborted) setAvailability(data);
      })
      .catch(() => { if (!request.signal.aborted) setAvailability(failed); })
      .finally(() => window.clearTimeout(timer));
    return () => { window.clearTimeout(timer); request.abort(); };
  }, [attempt, initial]);
  return availability && { ...availability, retry() { setAvailability(undefined); setAttempt(n => n + 1); } };
}
