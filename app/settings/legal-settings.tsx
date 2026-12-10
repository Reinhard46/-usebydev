"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, X } from "lucide-react";
import { useAccountSession } from "../auth/client";
import AppSelect from "../ui/app-select";
import { legalDocumentTitles } from "./legal-data";
import type { LegalDocumentCatalog, LegalDocumentId, TermsAcceptance } from "./legal-data";
import { workspaceDateFormatter } from "./workspace-region";
import "./legal-settings.css";

const options = (Object.keys(legalDocumentTitles) as LegalDocumentId[]).map((value) => ({
  value, label: legalDocumentTitles[value],
}));
const outlines: Partial<Record<LegalDocumentId, string>> = {
  privacy: "Privacy & Data has controls for profile visibility, your AI training preference, retention preferences, and account export.",
  cookies: "Usebydev uses essential storage for sign-in and security. You can record your optional cookie choices under Manage cookies in Privacy & Data.",
};
const acceptancePath = "/api/auth/workspace-legal/terms";

async function loadLegalData<Data>(url: string, fallback: string, options?: RequestInit): Promise<Data> {
  const response = await fetch(url, { cache: "no-store", ...options });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message || fallback);
  }
  return response.json();
}

export default function LegalSettings({ onOpenPrivacy, onOpenSupport }: {
  onOpenPrivacy: () => void;
  onOpenSupport: () => void;
}) {
  const session = useAccountSession();
  const userId = session.data?.user.id;
  const [catalog, setCatalog] = useState<LegalDocumentCatalog>();
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<LegalDocumentId>();
  const [acceptance, setAcceptance] = useState<{ userId: string; result: TermsAcceptance }>();
  const [acceptanceError, setAcceptanceError] = useState("");
  const [accepting, setAccepting] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const readerTitle = useRef<HTMLHeadingElement>(null);
  const focusReader = useRef(false);
  const readerOpen = selected !== undefined;
  const termsDigest = catalog?.published.terms?.digest;
  const termsStatus = acceptance && acceptance.userId === userId && acceptance.result.digest === termsDigest
    ? acceptance.result : undefined;

  useEffect(() => {
    const abort = new AbortController();
    loadLegalData<LegalDocumentCatalog>("/api/legal", "Could not load the legal documents.", { signal: abort.signal })
      .then(setCatalog)
      .catch((failure: Error) => {
        if (!abort.signal.aborted) setLoadError(failure.message);
      });
    return () => abort.abort();
  }, [revision]);

  useEffect(() => {
    if (!userId || !termsDigest) return;
    const abort = new AbortController();
    loadLegalData<TermsAcceptance>(acceptancePath, "Could not check your terms acceptance.", { signal: abort.signal })
      .then((result) => {
        if (result.digest !== termsDigest) throw new Error("The terms have changed. Reload the documents to review the current version.");
        setAcceptance({ userId, result });
      })
      .catch((failure: Error) => {
        if (!abort.signal.aborted) setAcceptanceError(failure.message);
      });
    return () => abort.abort();
  }, [userId, termsDigest, revision]);

  useEffect(() => {
    if (!selected || !focusReader.current) return;
    focusReader.current = false;
    readerTitle.current?.focus();
  }, [selected]);

  function reloadDocuments() {
    setCatalog(undefined);
    setAcceptance(undefined);
    setLoadError("");
    setAcceptanceError("");
    setRevision((current) => current + 1);
  }

  async function acceptTerms() {
    if (!userId || !termsDigest || accepting) return;
    setAccepting(true);
    setAcceptanceError("");
    try {
      const result = await loadLegalData<TermsAcceptance>(acceptancePath, "Could not record your terms acceptance.", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ digest: termsDigest }),
      });
      setAcceptance({ userId, result });
    } catch (failure) {
      setAcceptanceError(failure instanceof Error ? failure.message : "Could not record your terms acceptance.");
    } finally {
      setAccepting(false);
    }
  }

  function closeReader() {
    setSelected(undefined);
    opener.current?.focus();
  }

  const acceptanceTime = termsStatus?.acceptedAt && workspaceDateFormatter({ dateStyle: "medium", timeStyle: "short" })
    .format(new Date(termsStatus.acceptedAt));
  const publication = selected && catalog?.published[selected];

  return <section className="appearance-card legal-card" aria-labelledby="legal-documents-title">
    <h2 id="legal-documents-title">Current documents</h2>
    <p>Open a document to read it here. Terms acceptance is recorded for your signed-in account when a version is available.</p>
    {loadError && <div className="legal-error">
      <p role="alert">{loadError}</p><button type="button" className="secondary" onClick={reloadDocuments}>Retry</button>
    </div>}
    <ul className="legal-document-list">
      {options.map(({ value, label }) => {
        const document = catalog?.published[value];
        const readable = Boolean(document) || (value === "licenses" && Boolean(catalog?.packages.length));
        const accepted = value === "terms" && Boolean(acceptanceTime);
        const description = document ? `Version ${document.version}` : value === "licenses" && readable ? "Package license inventory" : "";
        const status = !catalog ? loadError ? "Unavailable" : "Loading"
          : !readable ? "Awaiting publication"
          : value !== "terms" ? "Current"
          : accepted ? "Accepted"
          : session.isPending ? "Checking"
          : !userId ? "Sign in to accept"
          : acceptanceError ? "Check acceptance"
          : termsStatus ? "Acceptance pending" : "Checking";
        return <li key={value} className="legal-document-row">
          <div><h3>{label}</h3>
            {description && <p>{description}{accepted && ` · Accepted ${acceptanceTime}`}</p>}
          </div>
          <span className="legal-document-status" data-accepted={accepted}>{status}</span>
          <button type="button" className="secondary legal-read" aria-expanded={selected === value}
            aria-controls="legal-document-reader" aria-label={`${readable ? "Read" : "View"} ${label}`}
            onClick={(event) => {
              if (selected === value) { closeReader(); return; }
              opener.current = event.currentTarget;
              focusReader.current = true;
              setSelected(value);
            }}>
            <BookOpen size={15} aria-hidden="true" /> {readable ? "Read" : "Details"}
          </button>
        </li>;
      })}
    </ul>

    <section id="legal-document-reader" className="legal-reader" aria-labelledby="legal-reader-title" hidden={!readerOpen}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        closeReader();
      }}>
      {selected && <>
        <div className="legal-reader-toolbar">
          <AppSelect<LegalDocumentId> label="Document" value={selected} onChange={setSelected} options={options} withinWorkspace />
          <button type="button" className="icon-button" aria-label="Close document" title="Close document" onClick={closeReader}>
            <X size={17} aria-hidden="true" />
          </button>
        </div>
        <h3 id="legal-reader-title" ref={readerTitle} tabIndex={-1}>{legalDocumentTitles[selected]}</h3>
        {!catalog ? <p role="status">{loadError || "Loading document…"}</p>
          : publication ? <>
            <p>Version {publication.version}</p>
            <div className="legal-reader-text">{publication.text}</div>
          </>
          : selected === "licenses" ? <>
            <p>Licenses for direct dependencies in the current release. Expand a package to read the notices it includes.</p>
            <ul className="legal-license-list">
              {catalog.packages.map(({ name, version, license, notices }) => <li key={name}>
                {notices.length ? <details>
                  <summary>{name} <span>{version} · {license}</span></summary>
                  {notices.map(({ file, text }) => <div key={file} className="legal-reader-text">{text}</div>)}
                </details> : <p>{name} <span>{version} · {license}</span></p>}
              </li>)}
            </ul>
          </>
          : <>
            <p>This document is awaiting publication in Usebydev. Contact Support for the applicable document.</p>
            {outlines[selected] && <p>{outlines[selected]}</p>}
            <div className="workspace-detail-actions">
              <button type="button" className="secondary" onClick={onOpenSupport}>Contact Support</button>
              {(selected === "privacy" || selected === "cookies") &&
                <button type="button" className="secondary" onClick={onOpenPrivacy}>Open Privacy &amp; Data</button>}
            </div>
          </>}
        {selected === "terms" && publication && <div className="legal-acceptance">
          {session.isPending ? <p role="status">Checking your sign-in…</p>
            : !userId ? <Link className="secondary" href="/login?next=/settings/legal">Sign in to accept</Link>
            : acceptanceTime ? <p role="status">Accepted {acceptanceTime}.</p>
            : termsStatus && !acceptanceError ? <button type="button" className="secondary" disabled={accepting}
              onClick={() => void acceptTerms()}>{accepting ? "Recording acceptance…" : `Accept Terms of Service (version ${publication.version})`}</button>
            : !acceptanceError && <p role="status">Checking your account’s acceptance…</p>}
          {acceptanceError && <div className="legal-error">
            <p role="alert">{acceptanceError}</p>
            <button type="button" className="secondary" onClick={reloadDocuments}>Reload documents</button>
          </div>}
        </div>}
      </>}
    </section>
  </section>;
}
