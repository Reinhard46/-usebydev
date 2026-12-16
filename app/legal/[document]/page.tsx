import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { legalDocumentFromSlug, legalDocumentTitles } from "../../settings/legal-data";
import { readerDocument } from "../../settings/legal-documents.server";
import DocumentView from "../document-view";

type Props = { params: Promise<{ document: string }> };

async function documentId(params: Props["params"]) {
  const { document } = await params;
  const id = legalDocumentFromSlug(document);
  if (!id) notFound();
  return id;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = await documentId(params);
  return { title: `${legalDocumentTitles[id]} · usebydev.com` };
}

export default async function LegalDocumentPage({ params }: Props) {
  const id = await documentId(params);
  await connection();
  return <DocumentView {...readerDocument(id)} />;
}
