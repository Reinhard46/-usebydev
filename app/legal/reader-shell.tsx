import type { ReactNode } from "react";
import Image from "next/image";
import { ArrowLeft, Headphones, X } from "lucide-react";
import { readerSearchLinks } from "./reader-navigation";
import ReaderSearch from "./reader-search";
import "./legal-reader.css";

export default function ReaderShell({ children, close }: { children: ReactNode; close?: () => void }) {
  return <div className="legal-document-page">
    <header className="legal-document-top">
      <div className="legal-document-top-inner">
        <a className="legal-brand" href="/build" aria-label="UseByDev home">
          <Image src="/favicon.svg" width={54} height={54} alt="" loading="eager" unoptimized />
          <span><strong>UseBy<span>Dev</span></strong><small>usebydev.com</small></span>
        </a>
        <div className="legal-header-actions">
          {close
            ? <button type="button" className="legal-back" onClick={close}><X size={16} aria-hidden="true" /> Close</button>
            : <a className="legal-back" href="/settings/legal"><ArrowLeft size={16} aria-hidden="true" /> Legal &amp; Terms</a>}
          <ReaderSearch links={readerSearchLinks} />
        </div>
      </div>
    </header>
    {children}
    <a className="legal-support-link" href="/settings/support"><Headphones size={18} aria-hidden="true" /> Contact Support</a>
  </div>;
}
