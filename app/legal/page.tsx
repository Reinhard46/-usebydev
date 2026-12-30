import { ArrowRight } from "lucide-react";
import { connection } from "next/server";
import PublicPage from "../home/public-page";
import { legalDocumentHref, legalDocumentIds, legalDocumentTitles, legalDraftIds } from "../settings/legal-data";
import { publishedLegalDocuments } from "../settings/legal-documents.server";
import { documentIcons } from "./reader-navigation";
import styles from "./directory.module.css";

export const metadata = { title: "Legal documents · UseByDev" };

export default async function LegalDirectory() {
  await connection();
  const published = publishedLegalDocuments();

  return <PublicPage>
    <main className={styles.directory}>
      <h1>Legal documents</h1>
      <p>Read the policies and notices available during preview. Drafts are still under review.</p>
      <nav aria-label="Legal documents">
        {legalDocumentIds.map(id => {
          const Icon = documentIcons[id];
          const document = published[id];
          const status = document ? "Version " + document.version
            : legalDraftIds.has(id) ? "Draft · Awaiting approval"
            : id === "licenses" ? "Package notices" : "Overview · Official list pending";
          return <a href={legalDocumentHref(id)} key={id}>
            <Icon aria-hidden="true" size={22} />
            <span>{legalDocumentTitles[id]}</span>
            <small data-draft={!document && legalDraftIds.has(id) || undefined}>{status}</small>
            <ArrowRight size={19} aria-hidden="true" />
          </a>;
        })}
      </nav>
      <p>Have a question? <a href="/help#contact">Contact support</a></p>
    </main>
  </PublicPage>;
}
