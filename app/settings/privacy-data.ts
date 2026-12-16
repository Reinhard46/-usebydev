export const retentionOptions = [
  { value: "30-days", label: "30 days" },
  { value: "90-days", label: "90 days" },
  { value: "1-year", label: "1 year" },
  { value: "forever", label: "Forever" },
] as const;

export type RetentionPeriod = (typeof retentionOptions)[number]["value"];
export type PrivacyPreferences = {
  visibility: "public" | "private";
  trainingOptOut: boolean;
  chatRetention: RetentionPeriod;
  snapshotRetention: RetentionPeriod;
};
export type PrivacySnapshot = PrivacyPreferences & {
  profileId: string | null;
  exportRequestedAt: string | null;
};

export const privacyDefaults: PrivacySnapshot = {
  visibility: "private", trainingOptOut: true, chatRetention: "1-year", snapshotRetention: "forever",
  profileId: null, exportRequestedAt: null,
};

export function isRetentionPeriod(value: unknown): value is RetentionPeriod {
  return retentionOptions.some((option) => option.value === value);
}

export function matchesPrivacyAccount(userId: string, expected: unknown) {
  return !!userId && expected === userId;
}

export function readPrivacySnapshot(value: unknown, accountId: string): PrivacySnapshot {
  const row = value as Partial<PrivacySnapshot> & { accountId?: unknown } | null;
  if (!row || !matchesPrivacyAccount(accountId, row.accountId)
    || (row.visibility !== "private" && row.visibility !== "public")
    || typeof row.trainingOptOut !== "boolean"
    || !isRetentionPeriod(row.chatRetention) || !isRetentionPeriod(row.snapshotRetention)
    || !(row.profileId === null && row.visibility === "private"
      || typeof row.profileId === "string" && /^[a-f0-9-]{36}$/.test(row.profileId))
    || !(row.exportRequestedAt === null || typeof row.exportRequestedAt === "string"
      && Number.isFinite(Date.parse(row.exportRequestedAt)))) {
    throw new Error("Could not verify the saved privacy settings.");
  }
  return row as PrivacySnapshot;
}

export type PrivacyChange = {
  [K in keyof PrivacyPreferences]: { field: K; value: PrivacyPreferences[K] }
}[keyof PrivacyPreferences] | { field: "export"; downloading: boolean };

// Only the first request is in flight. Replace any waiting edit to the same field.
export function queuePrivacyChange(queue: PrivacyChange[], change: PrivacyChange): PrivacyChange[] {
  const [active, ...waiting] = queue;
  if (!active) return [change];
  if (change.field === "export") return queue.some(({ field }) => field === "export") ? queue : [...queue, change];
  const next = [active, ...waiting.filter(({ field }) => field !== change.field)];
  if (active.field === change.field && active.value === change.value) return next;
  return [...next, change];
}

export function previewPrivacyChanges(saved: PrivacySnapshot, queue: PrivacyChange[]): PrivacySnapshot {
  const preview = { ...saved };
  for (const change of queue) {
    if (change.field !== "export") Object.assign(preview, { [change.field]: change.value });
  }
  return preview;
}
