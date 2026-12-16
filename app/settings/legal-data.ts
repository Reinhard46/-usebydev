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

export const legalDocumentSlugs = {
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

export type LegalReaderData = {
  id: LegalDocumentId;
  document: PublishedLegalDocument | null;
  packages: LegalDocumentCatalog["packages"];
};

export type LegalDocumentSummary = {
  documents: Partial<Record<LegalDocumentId, Omit<PublishedLegalDocument, "text">>>;
  packageCount: number;
};

export type TermsAcceptance = {
  accountId: string;
  digest: string | null;
  acceptedAt: string | null;
};

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function readLegalSummary(value: unknown): LegalDocumentSummary {
  const invalid = () => new Error("Could not verify the legal documents. Try again.");
  if (!record(value) || !record(value.documents) || typeof value.packageCount !== "number"
    || !Number.isSafeInteger(value.packageCount) || value.packageCount < 0) throw invalid();
  const documents: LegalDocumentSummary["documents"] = {};
  for (const id of legalDocumentIds) {
    if (!(id in value.documents)) continue;
    const item = value.documents[id];
    if (!record(item) || typeof item.version !== "string" || !item.version.trim() || item.version.length > 80
      || typeof item.digest !== "string" || !/^[a-f0-9]{64}$/.test(item.digest)) throw invalid();
    documents[id] = { version: item.version, digest: item.digest };
  }
  return { documents, packageCount: value.packageCount };
}

export function readLegalReader(value: unknown, id: LegalDocumentId): LegalReaderData {
  const invalid = () => new Error("Could not verify the document.");
  if (!record(value) || value.id !== id || !Array.isArray(value.packages)) throw invalid();
  const { document, packages } = value;
  if (document !== null) {
    if (!record(document) || typeof document.text !== "string" || !document.text.trim()) throw invalid();
    readLegalSummary({ documents: { [id]: document }, packageCount: 0 });
  }
  if (packages.some(item => !record(item) || typeof item.name !== "string" || typeof item.version !== "string"
    || typeof item.license !== "string" || !Array.isArray(item.notices)
    || item.notices.some(notice => !record(notice) || typeof notice.file !== "string" || typeof notice.text !== "string")))
    throw invalid();
  if (packages.length && (id !== "licenses" || document)) throw invalid();
  return { id, document: document as PublishedLegalDocument | null, packages };
}

export function readAcceptance(value: unknown, account: string, digest: string): TermsAcceptance {
  if (!record(value) || !account || value.accountId !== account)
    throw new Error("Your sign-in changed. Reload to check your account.");
  if (!digest || value.digest !== digest)
    throw new Error("The terms have changed. Reload to review the current version.");
  const date = value.acceptedAt;
  if (date !== null && (typeof date !== "string" || !Number.isFinite(Date.parse(date))
    || new Date(date).toISOString() !== date)) throw new Error("Could not verify the acceptance date.");
  return { accountId: account, digest, acceptedAt: typeof date === "string" ? date : null };
}

export class LegalRequestError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function loadLegalData(url: string, fallback: string, options?: RequestInit): Promise<unknown> {
  const response = await fetch(url, { cache: "no-store", ...options });
  if (!response.ok) {
    const message = [401, 403].includes(response.status) ? "Your sign-in changed. Reload to check your account."
      : response.status === 409 ? "The terms have changed. Reload to review the current version." : fallback;
    throw new LegalRequestError(response.status, message);
  }
  try { return await response.json(); } catch { throw new Error(fallback); }
}
