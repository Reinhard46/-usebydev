"use client";

import { useEffect, useState } from "react";
import { BookOpen, ShieldCheck } from "lucide-react";
import { legalDocumentHref, legalDocumentIds, legalDocumentTitles, legalDraftIds, loadLegalData } from "./legal-data";
import type { LegalDocumentId, LegalDocumentSummary } from "./legal-data";
import { useTermsAcceptance } from "./use-terms-acceptance";
import "./legal-settings.css";

const descriptions: Record<LegalDocumentId, string> = {
  terms: "Account access, projects, and use of the service.",
  privacy: "How Usebydev handles personal information.",
  cookies: "Cookies, browser storage, and consent choices.",
  dpa: "Processing personal data on a customer’s behalf.",
  subprocessors: "Infrastructure and connected service providers.",
  licenses: "License terms and notices for third-party software.",
};

export default function LegalSettings() {
  const [catalog, setCatalog] = useState<LegalDocumentSummary>();
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const publishedTerms = catalog?.documents.terms;
  const acceptance = useTermsAcceptance(publishedTerms?.digest, revision);
  const termsHref = legalDocumentHref("terms");

  useEffect(() => {
    const abort = new AbortController();
    loadLegalData<LegalDocumentSummary>("/api/legal?view=summary", "Could not load the legal documents.", { signal: abort.signal })
      .then((data) => {
        if (!abort.signal.aborted) setCatalog(data);
      })
      .catch((failure: Error) => {
        if (!abort.signal.aborted) setLoadError(failure.message);
      });
    return () => abort.abort();
  }, [revision]);

  function reloadDocuments() {
    setCatalog(undefined);
    setLoadError("");
    setRevision((current) => current + 1);
  }

  return <div className="legal-settings-cards">
    <section className="appearance-card legal-card legal-acceptance-card" aria-labelledby="legal-acceptance-title">
      <span className="legal-acceptance-icon"><ShieldCheck size={20} aria-hidden="true" /></span>
      <div className="legal-acceptance-content">
        <h2 id="legal-acceptance-title">Terms of Service acceptance</h2>
        {loadError ? <p role="alert">{loadError}</p>
          : !catalog || (publishedTerms && acceptance.checkingSession) ? <p role="status">Checking availability…</p>
          : !publishedTerms ? <p>Acceptance opens when the approved Terms of Service are published.</p>
          : acceptance.sessionError ? <p role="alert">Could not check your sign-in.</p>
          : !acceptance.userId ? <p>Sign in to check your acceptance of version {publishedTerms.version}.</p>
          : acceptance.error ? <p role="alert">{acceptance.error}</p>
          : acceptance.acceptedAt ? <p role="status">You accepted version {publishedTerms.version} on {acceptance.acceptedAt}.</p>
          : acceptance.status ? <p role="status">Version {publishedTerms.version} is ready for your review and acceptance.</p>
          : <p role="status">Checking your account’s acceptance…</p>}
      </div>
      <div className="legal-acceptance-action">
        {loadError || acceptance.error || (publishedTerms && acceptance.sessionError)
          ? <button type="button" className="secondary" onClick={() => {
            if (acceptance.sessionError) void acceptance.refetchSession();
            reloadDocuments();
          }}>Retry</button>
          : catalog && !publishedTerms ? <span className="legal-document-status">Awaiting publication</span>
          : publishedTerms && !acceptance.checkingSession && !acceptance.userId
            ? <a className="secondary" href="/login?next=%2Fsettings%2Flegal">Sign in</a>
          : acceptance.acceptedAt ? <span className="legal-document-status" data-accepted="true">Accepted</span>
          : acceptance.status ? <a className="secondary" href={termsHref} target="_blank" rel="noopener"
            aria-label="Review terms (opens in a new tab)">Review terms</a>
          : null}
      </div>
    </section>

    <section className="appearance-card legal-card" aria-labelledby="legal-documents-title">
      <h2 id="legal-documents-title">Legal documents</h2>
      <p>Each document opens in a new tab.</p>
      <ul className="legal-document-list">
        {legalDocumentIds.map((id) => {
          const title = legalDocumentTitles[id];
          const document = catalog?.documents[id];
          const hasInventory = id === "licenses" && Boolean(catalog?.packageCount);
          const status = document || hasInventory ? "Current" : legalDraftIds.has(id) ? "Draft"
            : id === "subprocessors" ? "Overview" : "Awaiting publication";
          return <li key={id} className="legal-document-row">
            <div>
              <h3>{title}</h3>
              <p>{descriptions[id]}</p>
              {document && <p className="legal-document-version-label">Version {document.version}</p>}
              {!document && hasInventory && <p className="legal-document-version-label">{catalog?.packageCount} direct dependencies</p>}
            </div>
            {catalog ? <span className="legal-document-status">{status}</span> : <span />}
            <a href={legalDocumentHref(id)} target="_blank" rel="noopener"
              className="secondary legal-read" aria-label={`Read ${title} (opens in a new tab)`}>
              <BookOpen size={15} aria-hidden="true" /> Read
            </a>
          </li>;
        })}
      </ul>
    </section>
  </div>;
}
