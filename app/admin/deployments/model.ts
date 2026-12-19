export const statuses = ["Live", "Previous", "Failed", "Offline"] as const;
export const targets = ["Website", "Studio"] as const;
export type Period = "7" | "30" | "all";
export type Deployment = {
  id: string;
  project: string;
  target: typeof targets[number];
  status: typeof statuses[number];
  version: string;
  at: number | null;
  href?: string;
  issue?: "conflict" | "storage";
  // Only the latest outstanding attempt is actionable. Older failures stay in history.
  attention?: number;
  recovered?: boolean;
  health?: {
    status: "pending" | "checking" | "healthy" | "unhealthy";
    checked: number | null; failures: number; problem?: "unreachable" | "response" | "content" | "revision";
  };
  restored?: "restore" | "rollback";
  retries?: number;
  restore?: { source: number; current: number; version: number; name: string };
  retry?: { site: string; version: number; name: string };
};

export function offsetDay(now: number, delta: number) {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + delta);
  return date.getTime();
}

export function activity(rows: Deployment[], period: Period, now: number) {
  const start = period === "all" ? 0 : offsetDay(now, 1 - Number(period));
  const included = rows.filter(row => period === "all" || (row.at != null && row.at >= start));
  const undated = rows.filter(row => row.at === null).length;
  const earliest = included.reduce((min, row) => row.at === null ? min : Math.min(row.at, min), now);
  const span = period === "all" ? Math.max(7, Math.round((offsetDay(now, 1) - offsetDay(earliest, 0)) / 86400000)) : Number(period);
  const count = period === "30" ? 6 : 7;
  const width = Math.ceil(span / count);
  const buckets = Array.from({ length: count }, (_, i) => ({
    from: offsetDay(now, 1 - width * (count - i)),
    until: offsetDay(now, 1 - width * (count - 1 - i)),
    success: 0, failed: 0,
  }));
  let failed = 0;
  for (const row of included) {
    if (row.status === "Failed") failed++;
    if (row.at === null) continue;
    const bucket = buckets.find(item => row.at! >= item.from && row.at! < item.until);
    if (bucket) bucket[row.status === "Failed" ? "failed" : "success"]++;
  }
  return { included, buckets, width, failed, undated };
}

export function filterRows(rows: Deployment[], query: string, target: string, status: string, newest: boolean) {
  const term = query.trim().toLowerCase();
  return rows.filter(row => (!target || target === row.target) && (!status || status === row.status)
    && [row.project, row.version, row.id].some(field => field.toLowerCase().includes(term)))
    .sort((a,b) => {
      if (a.at === null || b.at === null) return Number(a.at === null) - Number(b.at === null);
      return newest ? b.at - a.at : a.at - b.at;
    });
}
