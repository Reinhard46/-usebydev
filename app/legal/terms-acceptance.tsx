"use client";

import { useState } from "react";
import Link from "next/link";
import { legalDocumentHref, loadLegalData } from "../settings/legal-data";
import type { TermsAcceptance } from "../settings/legal-data";
import { termsAcceptancePath, useTermsAcceptance } from "../settings/use-terms-acceptance";

export default function LegalTermsAcceptance({ digest, version }: { digest: string; version: string }) {
  const terms = useTermsAcceptance(digest);
  const [accepting, setAccepting] = useState(false);
  const [submissionError, setSubmissionError] = useState("");
  const error = submissionError || terms.error;
  const href = legalDocumentHref("terms");

  async function acceptTerms() {
    if (!terms.userId || !terms.status || accepting) return;
    setAccepting(true);
    setSubmissionError("");
    try {
      const result = await loadLegalData<TermsAcceptance>(termsAcceptancePath, "Could not record your terms acceptance.", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ digest }),
      });
      if (result.digest !== digest || !result.acceptedAt) {
        throw new Error("Could not confirm your terms acceptance. Reload the document to check.");
      }
      terms.recordAcceptance(result);
    } catch (failure) {
      setSubmissionError(failure instanceof Error ? failure.message : "Could not record your terms acceptance.");
    } finally {
      setAccepting(false);
    }
  }

  return <section id="accept-terms" className="legal-document-section legal-terms-actions">
    <h2>Terms acceptance</h2>
    {terms.checkingSession ? <p role="status">Checking your sign-in…</p>
      : terms.sessionError ? <div className="legal-terms-error">
        <p role="alert">Could not check your sign-in.</p>
        <button type="button" className="legal-back" onClick={() => void terms.refetchSession()}>Retry</button>
      </div>
      : !terms.userId ? <Link className="legal-action" href={`/login?next=${encodeURIComponent(href)}`}>Sign in to accept</Link>
      : terms.acceptedAt ? <p role="status">You accepted version {version} on {terms.acceptedAt}.</p>
      : terms.status && !terms.error ? <button type="button" className="legal-action" disabled={accepting}
        onClick={() => void acceptTerms()}>{accepting ? "Recording acceptance…" : `Accept Terms of Service (version ${version})`}</button>
      : !error && <p role="status">Checking your account’s acceptance…</p>}
    {terms.userId && error && <div className="legal-terms-error">
      <p role="alert">{error}</p>
      <a href={href}>Reload document</a>
    </div>}
  </section>;
}
