"use client";

import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import { legalDocumentHref } from "../settings/legal-data";
import { useTermsAcceptance } from "../settings/use-terms-acceptance";

export default function LegalTermsAcceptance({ digest, version }: { digest: string; version: string }) {
  const terms = useTermsAcceptance(digest);
  const href = legalDocumentHref("terms");
  const title = useRef<HTMLHeadingElement>(null);
  const restoreFocus = useRef(false);
  const reviewedBy = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    if (terms.userId && !reviewedBy.current) reviewedBy.current = terms.userId;
  }, [terms.userId]);
  const changed = reviewedBy.current && terms.userId && terms.userId !== reviewedBy.current;
  useLayoutEffect(() => {
    if (restoreFocus.current && !terms.saving) {
      restoreFocus.current = false;
      if (document.activeElement === document.body) title.current?.focus({ preventScroll: true });
    }
  }, [terms.saving, terms.acceptedAt, terms.error]);
  return <section id="accept-terms" className="legal-document-section legal-terms-actions">
    <h2 tabIndex={-1} ref={title}>Terms acceptance</h2>
    {terms.checkingSession ? <p role="status">Checking your sign-in…</p>
      : terms.sessionError ? <div className="legal-terms-error">
        <p role="alert">Could not check your sign-in.</p>
        <button type="button" className="legal-back" onClick={() => void terms.refetchSession()}>Retry</button>
      </div>
      : !terms.userId ? <Link className="legal-action" href={`/login?next=${encodeURIComponent(href)}`}>Sign in to accept</Link>
      : changed || terms.error ? <div className="legal-terms-error">
        <p role="alert">{changed ? "Your account changed. Reload to review the terms again." : terms.error}</p>
        <a href={href}>Reload document</a>
      </div>
      : terms.acceptedAt ? <p role="status">You accepted version {version} on {terms.acceptedAt}.</p>
      : terms.status || terms.saving ? <button type="button" className="legal-action" aria-disabled={terms.saving}
        onClick={() => { restoreFocus.current = true; terms.submit(); }}>{terms.saving ? "Checking acceptance…" : `Accept Terms of Service (version ${version})`}</button>
      : <p role="status">Checking your account’s acceptance…</p>}
  </section>;
}
