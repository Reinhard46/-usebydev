import type { Deployment } from "./model";

export type RetryResult = "published" | "changed" | "denied" | "failed";

export function livePath(item: Deployment) {
  return item.status === "Live" && item.href && /^\/(sites|published)\/[a-zA-Z0-9_-]+$/.test(item.href)
    ? item.href : null;
}

export function healthLabel(item: Deployment) {
  switch (item.health?.status) {
    case "pending": return "Check scheduled";
    case "checking": return "Rechecking";
    case "healthy": return "Healthy";
    case "unhealthy": return item.health.problem === "content" ? "Content error" :
      item.health.problem === "revision" ? "Version mismatch" :
      item.health.problem === "unreachable" ? "Unreachable" : "Page unavailable";
    default: return "";
  }
}

export function cause(item: Deployment) {
  if (item.health) return healthLabel(item);
  if (item.recovered) return "A later publish succeeded";
  if (item.issue === "conflict") return "Version changed";
  return "Publish failed";
}

export function diagnostic(item: Deployment) {
  return [
    item.project + " · " + item.target + " · " + item.version,
    "Release " + item.id + (item.at ? " · " + new Date(item.at).toISOString() : ""),
    item.status === "Failed" ? cause(item) : item.status,
    ...(item.health ? ["Site health · " + healthLabel(item)] : []),
    ...(item.restored ? [item.restored === "rollback" ? "Automatic rollback" : "Restored by owner"] : []),
    ...(item.attention && item.attention > 1 ? [item.attention + " consecutive failures"] : []),
  ].join("\n");
}

// CSV quoting and formula neutralisation are both needed for user-provided project names.
function field(value: string) {
  const safe = /^[\s\u0000-\u001f]*[=+@-]/.test(value) || /^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function reportCSV(rows: Deployment[]) {
  return [
    ["Project", "Target", "Status", "Version", "Time (UTC)", "Release ID", "Follow-up", "Live path", "Site health", "Last checked (UTC)", "Recovery", "Automatic retries"],
    ...rows.map(row => [row.project, row.target, row.status, row.version,
      row.at === null ? "" : new Date(row.at).toISOString(), row.id,
      row.attention ? cause(row) : row.recovered ? "Recovered" : "", livePath(row) ?? "",
      healthLabel(row), row.health?.checked ? new Date(row.health.checked).toISOString() : "",
      row.restored ?? "", String(row.retries ?? 0)]),
  ].map(row => row.map(field).join(",")).join("\r\n");
}

export function downloadReport(rows: Deployment[]) {
  const url = URL.createObjectURL(new Blob(["\ufeff", reportCSV(rows)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "deployments-" + new Date().toISOString().slice(0, 10) + ".csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
