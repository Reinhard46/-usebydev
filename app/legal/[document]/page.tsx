import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { legalDocumentFromSlug, legalDocumentTitles, legalDraftIds } from "../../settings/legal-data";
import { directPackageLicenses, publishedLegalDocuments } from "../../settings/legal-documents.server";
import { legalSections } from "../legal-sections";
import DocumentContents from "../document-contents";
import type { DocumentSectionLink } from "../document-contents";
import { documentIcons, ReaderNavigation, ReaderRelatedLinks } from "../reader-navigation";
import LegalTermsAcceptance from "../terms-acceptance";
import { usebydevLegalGuides } from "../usebydev-legal-guides";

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

function DocumentInline({ text }: { text: string }) {
  const tokens = text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\([^\s()]+\))/g);
  return tokens.map((token, index) => {
    if (index % 2 === 0) return token;
    if (token.startsWith("`")) return <code key={index}>{token.slice(1, -1)}</code>;
    if (token.startsWith("**")) return <strong key={index}>{token.slice(2, -2)}</strong>;
    const link = /^\[([^\]]+)\]\(([^\s()]+)\)$/.exec(token);
    if (!link) return token;
    const [, label, href] = link;
    const safeHref = /^(?:https?:\/\/|mailto:|#|\/(?![\/\\]))/i.test(href);
    return safeHref ? <a key={index} href={href}>{label}</a> : label;
  });
}

function DocumentBlock({ text }: { text: string }) {
  const lines = text.split("\n");
  const table = lines.map((line) => /^\s*\|(.+)\|\s*$/.exec(line)?.[1].split("|").map((cell) => cell.trim()));
  const [headers, divider, ...rows] = table;
  if (headers && divider && rows.length > 0 && divider.length === headers.length
    && divider.every((cell) => /^:?-{3,}:?$/.test(cell))
    && rows.every((row) => row?.length === headers.length)) {
    return <table className="legal-document-table">
      <thead><tr>{headers.map((cell, index) => <th key={index} scope="col"><DocumentInline text={cell} /></th>)}</tr></thead>
      <tbody>{rows.map((row, index) => <tr key={index}>
        {row.map((cell, column) => <td key={column}><DocumentInline text={cell} /></td>)}
      </tr>)}</tbody>
    </table>;
  }
  const bullets = lines.map((line) => /^\s*[-*•]\s+(.+)$/.exec(line)?.[1]);
  if (bullets.every((bullet) => bullet !== undefined)) {
    return <ul>{bullets.map((bullet, index) => <li key={index}><DocumentInline text={bullet} /></li>)}</ul>;
  }
  return <p><DocumentInline text={text} /></p>;
}

export default async function LegalDocumentPage({ params }: Props) {
  const id = await documentId(params);
  await connection();
  const document = publishedLegalDocuments()[id];
  const packages = id === "licenses" && !document ? directPackageLicenses() : [];
  const title = legalDocumentTitles[id];
  const Icon = documentIcons[id];
  const guide = document ? undefined : usebydevLegalGuides[id];
  const sections = legalSections(document?.text ?? guide ?? "");
  const contents: DocumentSectionLink[] = sections.map(({ id, title, blocks }) => ({ id, title, text: blocks.join("\n") }));
  if (packages.length) contents.push({
    id: "package-licenses",
    title: "Package licenses",
    text: packages.map(({ name, license }) => `${name} ${license}`).join("\n"),
  });
  if (id === "terms" && document) contents.push({ id: "accept-terms", title: "Terms acceptance" });

  return <div className="legal-document-layout">
    <aside className="legal-document-panel legal-document-navigation">
      <ReaderNavigation current={id} />
    </aside>

    <main key={id} className="legal-document-panel legal-document-article" aria-labelledby="legal-document-title" tabIndex={0}>
      <header className="legal-document-heading">
        <div className="legal-heading-title">
          <span className="legal-nav-icon"><Icon size={24} aria-hidden="true" /></span>
          <div><p className="legal-panel-label">Legal</p><h1 id="legal-document-title">{title}</h1></div>
        </div>
        {document && <p className="legal-document-version">Version {document.version}{id === "terms" ? " · Acceptance recorded per account" : ""}</p>}
        {guide && <p className="legal-document-version">{legalDraftIds.has(id) ? "Draft · Awaiting approval" : "Provider overview · Official list awaiting publication"}</p>}
        {packages.length > 0 && <p className="legal-document-version">{packages.length} direct dependencies in the current release</p>}
      </header>

      <details className="legal-mobile-nav">
        <summary>Browse documents and help</summary>
        <ReaderNavigation current={id} />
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
            {notices.length ? <><details>
              <summary><strong>{name}</strong> <span>{version} · {license}</span></summary>
              {notices.map(({ file, text }) => <pre key={file}>{text}</pre>)}
            </details>
            <div className="legal-print-notices">
              <strong>{name}</strong> <span>{version} · {license}</span>
              {notices.map(({ file, text }) => <pre key={file}>{text}</pre>)}
            </div></> : <p><strong>{name}</strong> <span>{version} · {license}</span></p>}
          </li>)}
        </ul>
      </section>}

      {!document && !guide && !packages.length && <section className="legal-document-section">
        <h2>Awaiting publication</h2>
        <p>This document is awaiting publication in Usebydev. Contact Support for the applicable document.</p>
        <p><a className="legal-action" href="/settings/support">Contact Support</a></p>
      </section>}
      {(guide || id === "cookies") && <section className="legal-document-section legal-guide-actions" aria-label="Related actions">
        {id === "cookies"
          ? <a className="legal-action" href="/settings/privacy#cookie-preferences">Open cookie preferences</a>
          : <a className="legal-action" href="/settings/privacy">Open Privacy &amp; Data</a>}
        <a className="legal-back" href="/settings/support">Contact Support</a>
      </section>}

      {["terms", "privacy", "cookies", "dpa", "subprocessors"].includes(id) &&
        <p className="legal-guest-contact"><a href="/settings/support#privacy-contact">Request a reply without signing in</a></p>}

      {id === "terms" && document && <LegalTermsAcceptance digest={document.digest} version={document.version} />}
    </main>

    <aside className="legal-document-panel legal-document-sidebar">
      {contents.length > 0 && <>
        <p className="legal-panel-label">On this page</p>
        <DocumentContents sections={contents} />
      </>}
      <ReaderRelatedLinks current={id} />
    </aside>
  </div>;
}
