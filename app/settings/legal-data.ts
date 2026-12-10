export const legalDocumentTitles = {
  terms: "Terms of Service",
  privacy: "Privacy Policy",
  cookies: "Cookie Policy",
  dpa: "Data Processing Addendum",
  subprocessors: "Subprocessors",
  licenses: "Third-Party Licenses",
} as const;

export type LegalDocumentId = keyof typeof legalDocumentTitles;

export type PublishedLegalDocument = {
  version: string;
  text: string;
  digest: string;
};

export type LegalDocumentCatalog = {
  published: Partial<Record<LegalDocumentId, PublishedLegalDocument>>;
  packages: { name: string; version: string; license: string; notices: { file: string; text: string }[] }[];
};

export type TermsAcceptance = {
  digest: string | null;
  acceptedAt: string | null;
};
