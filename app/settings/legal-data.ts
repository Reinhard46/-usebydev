export const legalDocumentTitles = {
  terms: "Terms of Service",
  privacy: "Privacy Policy",
  cookies: "Cookie Policy",
  dpa: "Data Processing Addendum",
  subprocessors: "Subprocessors",
  licenses: "Third-Party Licenses",
} as const;

export type LegalDocumentId = keyof typeof legalDocumentTitles;

export const legalDocumentIds = Object.keys(legalDocumentTitles) as LegalDocumentId[];
export const legalDraftIds: ReadonlySet<LegalDocumentId> = new Set(["terms", "privacy", "dpa"]);

const legalDocumentSlugs = {
  terms: "terms-of-service",
  privacy: "privacy-policy",
  cookies: "cookie-policy",
  dpa: "data-processing-addendum",
  subprocessors: "subprocessors",
  licenses: "third-party-licenses",
} satisfies Record<LegalDocumentId, string>;

export function legalDocumentHref(id: LegalDocumentId) {
  return `/legal/${legalDocumentSlugs[id]}`;
}

export function legalDocumentFromSlug(slug: string) {
  return legalDocumentIds.find((id) => legalDocumentSlugs[id] === slug);
}

export type PublishedLegalDocument = {
  version: string;
  text: string;
  digest: string;
};

export type LegalDocumentCatalog = {
  published: Partial<Record<LegalDocumentId, PublishedLegalDocument>>;
  packages: { name: string; version: string; license: string; notices: { file: string; text: string }[] }[];
};

export type LegalDocumentSummary = {
  documents: Partial<Record<LegalDocumentId, Omit<PublishedLegalDocument, "text">>>;
  packageCount: number;
};

export type TermsAcceptance = {
  digest: string | null;
  acceptedAt: string | null;
};

export async function loadLegalData<Data>(url: string, fallback: string, options?: RequestInit): Promise<Data> {
  const response = await fetch(url, { cache: "no-store", ...options });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message || fallback);
  }
  return response.json();
}
