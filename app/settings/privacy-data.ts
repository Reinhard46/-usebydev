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
