"use client";

import { useEffect, useState } from "react";

export function useAccountAvailability() {
  const [availability, setAvailability] = useState<{ configured: boolean; mail: boolean; google?: boolean; failed?: boolean }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    fetch("/api/auth/availability", { signal: request.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Account status unavailable.");
        const data = await response.json();
        if (!request.signal.aborted) setAvailability(data);
      })
      .catch(() => { if (!request.signal.aborted) setAvailability({ configured: false, mail: false, failed: true }); });
    return () => request.abort();
  }, [attempt]);
  return availability && { ...availability, retry() { setAvailability(undefined); setAttempt(n => n + 1); } };
}
