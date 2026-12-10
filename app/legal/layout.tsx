import type { ReactNode } from "react";
import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import "./legal-reader.css";

export default function LegalLayout({ children }: { children: ReactNode }) {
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
    {children}
  </div>;
}
