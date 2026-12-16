import { directPackageLicenses, publishedLegalDocuments, readerDocument } from "../../settings/legal-documents.server";
import { legalDocumentFromSlug, legalDocumentIds } from "../../settings/legal-data";
import type { LegalDocumentSummary } from "../../settings/legal-data";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const options = { headers: { "Cache-Control": "no-store" } };
  if (params.has("document")) {
    const id = legalDocumentFromSlug(params.get("document") ?? "");
    if (!id) return new Response(null, { ...options, status: 404 });
    return Response.json(readerDocument(id), options);
  }

  const published = publishedLegalDocuments();
  const packages = directPackageLicenses();
  if (params.get("view") === "summary") {
    const documents: LegalDocumentSummary["documents"] = {};
    for (const id of legalDocumentIds) {
      const document = published[id];
      if (document) documents[id] = { version: document.version, digest: document.digest };
    }
    return Response.json({ documents, packageCount: packages.length } satisfies LegalDocumentSummary, options);
  }
  return Response.json({ published, packages }, options);
}
