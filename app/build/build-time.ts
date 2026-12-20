// Use the page's monotonic clock across client-side navigation. Only durations are saved.
export type BuildTiming = { startedAt: number; elapsedMs?: number };

export function elapsed(timing: BuildTiming, now = performance.now()) {
  return timing.elapsedMs ?? Math.max(0, Math.floor(now - timing.startedAt));
}

export function duration(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const pad = (value: number) => String(value).padStart(2, "0");
  return (seconds >= 3600 ? Math.floor(seconds / 3600) + ":" : "") +
    pad(Math.floor(seconds / 60) % 60) + ":" + pad(seconds % 60);
}
