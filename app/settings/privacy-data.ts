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
