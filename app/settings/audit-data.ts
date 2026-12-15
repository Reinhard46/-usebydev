export const auditRanges = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
] as const;

export type AuditRange = typeof auditRanges[number]["value"];

export const auditExportLimit = 5000;

export type AuditEvent = {
  id: string;
  createdAt: string;
  action: string;
  subject: string;
  outcome: "succeeded" | "failed";
  ipAddress?: string | null;
  projectId?: string;
};

export type AuditGroup = {
  day: string;
  action: string;
  count: number;
  failed: number;
};

export type AccountAudit = {
  through: string;
  records: AuditEvent[];
  groups: AuditGroup[];
  actions: string[];
};

export function auditDays(range: AuditRange, today: string) {
  const midnight = Date.parse(today + "T00:00:00Z");
  return Array.from({ length: Number(range) }, (_, index) =>
    new Date(midnight - (Number(range) - 1 - index) * 86400000).toISOString().slice(0, 10));
}

export function inAuditPeriod(timestamp: number, startDay: string, through: string) {
  return timestamp >= Date.parse(startDay + "T00:00:00.000Z") && timestamp <= Date.parse(through);
}

export function resolveAuditProject(selected: string, projects: readonly { id: string }[]) {
  if (selected === "*" && projects.length) return selected;
  return projects.some(project => project.id === selected) ? selected : "";
}

export function auditRequestState(status: number) {
  if (status === 401) return "signed-out";
  return status === 200 ? "ready" : "unavailable";
}

export const auditTimeOptions = { dateStyle: "short", timeStyle: "short", timeZone: "UTC" } as const;
