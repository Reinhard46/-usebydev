"use client";

import { useEffect, useState } from "react";

export function useAccountAvailability() {
  const [availability, setAvailability] = useState<{ configured: boolean; mail: boolean }>();
  useEffect(() => {
    const request = new AbortController();
    fetch("/api/auth/availability", { signal: request.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Account status unavailable.");
        setAvailability(await response.json());
      })
      .catch(() => { if (!request.signal.aborted) setAvailability({ configured: false, mail: false }); });
    return () => request.abort();
  }, []);
  return availability;
}
