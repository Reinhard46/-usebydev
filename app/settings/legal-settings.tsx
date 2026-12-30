"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLegalReader } from "../legal/use-legal-reader";
import { BookOpen, ShieldCheck } from "lucide-react";
import { legalDocumentHref, legalDocumentIds, legalDocumentTitles, legalDraftIds, loadLegalData, readLegalSummary } from "./legal-data";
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
  const { onRead, reader } = useLegalReader("workspace");
  const [catalog, setCatalog] = useState<LegalDocumentSummary>();
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const publishedTerms = catalog?.documents.terms;
  const acceptance = useTermsAcceptance(publishedTerms?.digest, revision);
  const termsHref = legalDocumentHref("terms");

  // A review can finish inside this tab, without a browser focus event.
  const reading = !!reader;
  const wasReading = useRef(false);
  useEffect(() => {
    if (wasReading.current && !reading) void acceptance.refresh();
    wasReading.current = reading;
  }, [reading, acceptance.refresh]);
  const needsRetry = Boolean(loadError || (publishedTerms && (acceptance.error || acceptance.sessionError)));

  const card = useRef<HTMLHeadingElement>(null);
  const retried = useRef<HTMLButtonElement | null>(null);

  useLayoutEffect(() => {
    const key = "usebydev.legal.scroll";
    const content = card.current?.closest(".legal-page");
    const frame = content?.parentElement;
    function remember() {
      try { sessionStorage.setItem(key, JSON.stringify([window.scrollY, frame?.scrollTop ?? 0])); } catch {}
    }
    try {
      const previous = JSON.parse(sessionStorage.getItem(key) ?? "null");
      sessionStorage.removeItem(key);
      const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
      if (navigation?.type === "reload" && Array.isArray(previous) && previous.every(Number.isFinite)) {
        window.scrollTo({ top: previous[0], behavior: "instant" });
        if (frame) frame.scrollTop = previous[1];
      }
    } catch {}
    window.addEventListener("pagehide", remember);
    return () => window.removeEventListener("pagehide", remember);
  }, []);

  useEffect(() => {
    let current: AbortController | undefined;
    async function refresh() {
      current?.abort();
      const abort = new AbortController();
      current = abort;
      try {
        const data = readLegalSummary(await loadLegalData("/api/legal?view=summary",
          "Could not load the legal documents.", { signal: abort.signal }));
        if (abort.signal.aborted) return;
        setCatalog(data);
        setLoadError("");
      } catch {
        if (!abort.signal.aborted) setLoadError("Could not verify the current documents. Please retry.");
      }
    }
    function check() { if (!document.hidden) void refresh(); }
    void refresh();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      current?.abort();
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [revision]);

  useLayoutEffect(() => {
    if (retried.current && !needsRetry) {
      if (document.activeElement === document.body || document.activeElement === retried.current)
        card.current?.focus({ preventScroll: true });
      retried.current = null;
    }
  }, [needsRetry]);

  function reloadDocuments(button: HTMLButtonElement) {
    retried.current = button;
    setRevision((current) => current + 1);
  }

  return <div className="legal-settings-cards">
    {reader}
    <section className="appearance-card legal-card legal-acceptance-card" aria-labelledby="legal-acceptance-title">
      <span className="legal-acceptance-icon"><ShieldCheck size={20} aria-hidden="true" /></span>
      <div className="legal-acceptance-content">
        <h2 id="legal-acceptance-title" ref={card} tabIndex={-1}>Terms of Service acceptance</h2>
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
        {needsRetry
          ? <button type="button" className="secondary" onClick={(event) => {
            if (!loadError && publishedTerms && acceptance.sessionError) void acceptance.refetchSession();
            reloadDocuments(event.currentTarget);
          }}>Retry</button>
          : catalog && !publishedTerms ? <span className="legal-document-status">Awaiting publication</span>
          : publishedTerms && !acceptance.checkingSession && !acceptance.userId
            ? <a className="secondary" href="/login?next=%2Fsettings%2Flegal">Sign in</a>
          : acceptance.acceptedAt ? <span className="legal-document-status" data-accepted="true">Accepted</span>
          : acceptance.status ? <a className="secondary" href={termsHref} aria-haspopup="dialog" onClick={onRead}>Review terms</a>
          : null}
      </div>
    </section>

    <section className="appearance-card legal-card" aria-labelledby="legal-documents-title">
      <h2 id="legal-documents-title">Legal documents</h2>
      <p>Read a document here, then close it to return to this list.</p>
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
              {document && !loadError && <p className="legal-document-version-label">Version {document.version}</p>}
              {!document && hasInventory && !loadError && <p className="legal-document-version-label">{catalog?.packageCount} direct dependencies</p>}
            </div>
            {catalog && !loadError ? <span className="legal-document-status">{status}</span>
              : <span className="legal-badge-space" aria-hidden="true" />}
            <a href={legalDocumentHref(id)} aria-haspopup="dialog" onClick={onRead}
              className="secondary legal-read" aria-label={`Read ${title}`}>
              <BookOpen size={15} aria-hidden="true" /> Read
            </a>
          </li>;
        })}
      </ul>
    </section>
  </div>;
}
