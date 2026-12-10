import { directPackageLicenses, publishedLegalDocuments } from "../../settings/legal-documents.server";

export async function GET() {
  return Response.json({
    published: publishedLegalDocuments(),
    packages: directPackageLicenses(),
  }, { headers: { "Cache-Control": "no-store" } });
}
