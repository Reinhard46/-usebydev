import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { headers } from "next/headers";
import { usebydevAuth } from "../../auth/server";
import { legalDocumentFromSlug, legalDocumentTitles } from "../../settings/legal-data";
import { readerDocument } from "../../settings/legal-documents.server";
import DocumentView from "../document-view";
import ReaderShell from "../reader-shell";
import PublicDocument from "../public-document";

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
  const data = readerDocument(id);
  // The documents remain public even when the account service is unavailable.
  let workspace = false;
  try {
    const auth = await usebydevAuth();
    const session = await auth?.api.getSession({
      headers: await headers(), query: { disableCookieCache: true, disableRefresh: true },
    });
    workspace = Boolean(session?.user.emailVerified);
  } catch { /* Use public help links. */ }
  if (id === "terms" || id === "privacy" || id === "cookies") return <PublicDocument {...data} workspace={workspace} />;
  return <ReaderShell workspace={workspace}><DocumentView {...data} workspace={workspace} /></ReaderShell>;
}
