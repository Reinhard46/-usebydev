import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, BookOpen, Cookie, FileText, Headphones, Scale, ScrollText, Server, ShieldCheck } from "lucide-react";
import { legalDocumentFromSlug, legalDocumentHref, legalDocumentIds, legalDocumentTitles } from "../../settings/legal-data";
import type { LegalDocumentId } from "../../settings/legal-data";
import { directPackageLicenses, publishedLegalDocuments } from "../../settings/legal-documents.server";
import { legalSections } from "../legal-sections";
import DocumentContents from "../document-contents";
import type { DocumentSectionLink } from "../document-contents";
import LegalTermsAcceptance from "../terms-acceptance";
import { usebydevDataGuides } from "../usebydev-data-guides";
import "../legal-reader.css";

type Props = { params: Promise<{ document: string }> };

const documentIcons = {
  terms: ScrollText,
  privacy: ShieldCheck,
  cookies: Cookie,
  dpa: FileText,
  subprocessors: Server,
  licenses: Scale,
};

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

function DocumentsNavigation({ current }: { current: LegalDocumentId }) {
  return <nav aria-label="Legal documents">
    <ul className="legal-nav-list">
      {legalDocumentIds.map((id) => {
        const Icon = documentIcons[id];
        return <li key={id}><a href={legalDocumentHref(id)} aria-current={id === current ? "page" : undefined}>
          <span className="legal-nav-icon"><Icon size={17} aria-hidden="true" /></span>
          <span>{legalDocumentTitles[id]}</span>
        </a></li>;
      })}
    </ul>
  </nav>;
}

function DocumentBlock({ text }: { text: string }) {
  const lines = text.split("\n");
  const bullets = lines.map((line) => /^\s*[-*•]\s+(.+)$/.exec(line)?.[1]);
  if (bullets.every((bullet) => bullet !== undefined)) {
    return <ul>{bullets.map((bullet, index) => <li key={index}>{bullet}</li>)}</ul>;
  }
  return <p>{text}</p>;
}

export default async function LegalDocumentPage({ params }: Props) {
  const id = await documentId(params);
  await connection();
  const document = publishedLegalDocuments()[id];
  const packages = id === "licenses" && !document ? directPackageLicenses() : [];
  const title = legalDocumentTitles[id];
  const Icon = documentIcons[id];
  const guide = document ? undefined : usebydevDataGuides[id];
  const sections = legalSections(document?.text ?? guide ?? "");
  const contents: DocumentSectionLink[] = sections.map(({ id, title, blocks }) => ({ id, title, text: blocks.join("\n") }));
  if (packages.length) contents.push({ id: "package-licenses", title: "Package licenses" });
  if (id === "terms" && document) contents.push({ id: "accept-terms", title: "Terms acceptance" });

  return <div className="legal-document-page">
    <header className="legal-document-top">
      <div className="legal-document-top-inner">
        <a className="legal-brand" href="/build">
          <Image src="/code-u.svg" width={32} height={32} alt="" />
          <span>usebydev.com</span>
        </a>
        <a className="legal-back" href="/settings/legal"><ArrowLeft size={16} aria-hidden="true" /> Legal &amp; Terms</a>
      </div>
    </header>

    <div className="legal-document-layout">
      <aside className="legal-document-panel legal-document-navigation">
        <p className="legal-panel-label">Legal documents</p>
        <DocumentsNavigation current={id} />
      </aside>

      <main className="legal-document-panel legal-document-article">
        <header className="legal-document-heading">
          <div className="legal-heading-title">
            <span className="legal-nav-icon"><Icon size={24} aria-hidden="true" /></span>
            <div><p className="legal-panel-label">Legal</p><h1>{title}</h1></div>
          </div>
          {document && <p className="legal-document-version">Version {document.version}</p>}
          {guide && <p className="legal-document-version">Product information · Policy awaiting publication</p>}
        </header>

        <details className="legal-mobile-nav">
          <summary>Legal documents</summary>
          <DocumentsNavigation current={id} />
        </details>
        {contents.length > 0 && <details className="legal-mobile-nav legal-mobile-contents">
          <summary>On this page</summary>
          <DocumentContents sections={contents} />
        </details>}

        {sections.map((section) => <section key={section.id} id={section.id} className="legal-document-section">
          <h2>{section.title}</h2>
          {section.blocks.map((block, index) => <DocumentBlock key={index} text={block} />)}
        </section>)}

        {packages.length > 0 && <section id="package-licenses" className="legal-document-section">
          <h2>Package licenses</h2>
          <p>Licenses for direct dependencies in the current release. Expand a package to read its notices.</p>
          <ul className="legal-package-list">
            {packages.map(({ name, version, license, notices }) => <li key={name}>
              {notices.length ? <details>
                <summary><strong>{name}</strong> <span>{version} · {license}</span></summary>
                {notices.map(({ file, text }) => <pre key={file}>{text}</pre>)}
              </details> : <p><strong>{name}</strong> <span>{version} · {license}</span></p>}
            </li>)}
          </ul>
        </section>}

        {!document && !guide && !packages.length && <section className="legal-document-section">
          <h2>Awaiting publication</h2>
          <p>This document is awaiting publication in Usebydev. Contact Support for the applicable document.</p>
          <p><a className="legal-action" href="/settings/support">Contact Support</a></p>
        </section>}
        {guide && <section className="legal-document-section legal-guide-actions" aria-label="Privacy settings and support">
          <a className="legal-action" href="/settings/privacy">Open Privacy &amp; Data</a>
          <a className="legal-back" href="/settings/support">Contact Support</a>
        </section>}

        {id === "terms" && document && <LegalTermsAcceptance digest={document.digest} version={document.version} />}
      </main>

      <aside className="legal-document-panel legal-document-sidebar">
        {contents.length > 0 && <>
          <p className="legal-panel-label">On this page</p>
          <DocumentContents sections={contents} />
        </>}
        <p className="legal-panel-label">Quick links</p>
        <nav aria-label="Quick links">
          <ul className="legal-nav-list">
            <li><a href="/settings/legal"><span className="legal-nav-icon"><BookOpen size={17} aria-hidden="true" /></span>Legal &amp; Terms</a></li>
            <li><a href="/settings/privacy"><span className="legal-nav-icon"><ShieldCheck size={17} aria-hidden="true" /></span>Privacy &amp; Data</a></li>
            <li><a href="/settings/support"><span className="legal-nav-icon"><Headphones size={17} aria-hidden="true" /></span>Contact Support</a></li>
          </ul>
        </nav>
      </aside>
    </div>
  </div>;
}
