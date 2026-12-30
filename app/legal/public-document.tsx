import PublicPage from "../home/public-page";
import { legalDocumentHref, legalDocumentTitles, type LegalReaderData } from "../settings/legal-data";
import DocumentContents, { type DocumentSectionLink } from "./document-contents";
import { DocumentBlock } from "./document-view";
import { legalSections } from "./legal-sections";
import { documentIcons, readerSearchLinks } from "./reader-navigation";
import ReaderSearch from "./reader-search";
import LegalTermsAcceptance from "./terms-acceptance";
import { usebydevLegalGuides } from "./usebydev-legal-guides";
import "./legal-reader.css";
import "./public-document.css";

export default function PublicDocument({ id, document, workspace }: LegalReaderData & { workspace: boolean }) {
  const Icon = documentIcons[id];
  const sections = legalSections(document?.text ?? usebydevLegalGuides[id] ?? "");
  const contents: DocumentSectionLink[] = sections.map(({ id, title, blocks }) => ({ id, title, text: blocks.join("\n") }));
  if (id === "terms" && document) contents.push({ id: "accept-terms", title: "Terms acceptance" });

  return <PublicPage>
    <main className="public-document">
      <header>
        <h1><Icon aria-hidden="true" />{legalDocumentTitles[id]}</h1>
        {document ? <span>Version {document.version}</span> : <strong>Draft · Awaiting approval</strong>}
        <ReaderSearch links={readerSearchLinks(workspace)} />
      </header>
      <div className="public-document-columns">
        <aside>
          <h2>On this page</h2>
          <DocumentContents sections={contents} />
        </aside>
        <article>
          <details className="public-contents" suppressHydrationWarning>
            <summary>On this page</summary>
            <DocumentContents sections={contents} />
          </details>
          {sections.map(section => <section key={section.id} id={section.id} className="legal-document-section">
            <h2>{section.title}</h2>
            {section.blocks.map((block, index) => <DocumentBlock key={index} text={block} workspace={workspace} />)}
          </section>)}
          {id === "terms" && document && <LegalTermsAcceptance digest={document.digest} version={document.version} />}
          <nav aria-label="Related documents and help">
            <a href="/help#contact">Contact support</a>
            {(["terms", "privacy", "cookies"] as const).filter(other => other !== id).map(other =>
              <a key={other} href={legalDocumentHref(other)}>{legalDocumentTitles[other]}</a>)}
            {id === "cookies" && <a href="#cookie-preferences">Cookie preferences</a>}
            <a href={workspace ? "/settings/legal" : "/legal"}>All legal documents</a>
          </nav>
        </article>
      </div>
    </main>
  </PublicPage>;
}
