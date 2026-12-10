"use client";

import { useEffect, useState } from "react";
import { BookOpen } from "lucide-react";
import { legalDocumentHref, legalDocumentIds, legalDocumentTitles, loadLegalData } from "./legal-data";
import type { LegalDocumentCatalog } from "./legal-data";
import { useTermsAcceptance } from "./use-terms-acceptance";
import "./legal-settings.css";

export default function LegalSettings() {
  const [catalog, setCatalog] = useState<LegalDocumentCatalog>();
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const terms = useTermsAcceptance(catalog?.published.terms?.digest, revision);

  useEffect(() => {
    const abort = new AbortController();
    loadLegalData<LegalDocumentCatalog>("/api/legal", "Could not load the legal documents.", { signal: abort.signal })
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

  return <section className="appearance-card legal-card" aria-labelledby="legal-documents-title">
    <h2 id="legal-documents-title">Current documents</h2>
    <p>Each document opens in a new tab.</p>
    {loadError && <div className="legal-error">
      <p role="alert">{loadError}</p><button type="button" className="secondary" onClick={reloadDocuments}>Retry</button>
    </div>}
    <ul className="legal-document-list">
      {legalDocumentIds.map((id) => {
        const label = legalDocumentTitles[id];
        const document = catalog?.published[id];
        const hasInventory = id === "licenses" && Boolean(catalog?.packages.length);
        const hasDraft = (id === "terms" || id === "privacy") && Boolean(catalog) && !document;
        const acceptedAt = id === "terms" ? terms.acceptedAt : undefined;
        const description = document ? `Version ${document.version}` : hasInventory ? "Package license inventory" : "";
        const status = !catalog ? loadError ? "Unavailable" : "Loading"
          : hasDraft ? "Draft"
          : !document && !hasInventory ? "Awaiting publication"
          : id !== "terms" ? "Current"
          : acceptedAt ? "Accepted"
          : terms.checkingSession ? "Checking"
          : !terms.userId ? "Sign in to accept"
          : terms.error ? "Check acceptance"
          : terms.status ? "Acceptance pending" : "Checking";
        return <li key={id} className="legal-document-row">
          <div><h3>{label}</h3>
            {description && <p>{description}{acceptedAt && ` · Accepted ${acceptedAt}`}</p>}
          </div>
          <span className="legal-document-status" data-accepted={Boolean(acceptedAt)}>{status}</span>
          <a href={legalDocumentHref(id)} target="_blank" rel="noopener"
            className="secondary legal-read" aria-label={`Read ${label} (opens in a new tab)`}>
            <BookOpen size={15} aria-hidden="true" /> Read
          </a>
        </li>;
      })}
    </ul>
  </section>;
}
