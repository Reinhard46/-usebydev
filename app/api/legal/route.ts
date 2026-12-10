import { directPackageLicenses, publishedLegalDocuments } from "../../settings/legal-documents.server";
import { legalDocumentIds } from "../../settings/legal-data";
import type { LegalDocumentSummary } from "../../settings/legal-data";

export async function GET(request: Request) {
  const published = publishedLegalDocuments();
  const packages = directPackageLicenses();
  const options = { headers: { "Cache-Control": "no-store" } };
  if (new URL(request.url).searchParams.get("view") === "summary") {
    const documents: LegalDocumentSummary["documents"] = {};
    for (const id of legalDocumentIds) {
      const document = published[id];
      if (document) documents[id] = { version: document.version, digest: document.digest };
    }
    return Response.json({ documents, packageCount: packages.length } satisfies LegalDocumentSummary, options);
  }
  return Response.json({ published, packages }, options);
}
