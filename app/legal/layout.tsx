import { Suspense, type ReactNode } from "react";
import ReaderShell from "./reader-shell";

export default function LegalLayout({ children }: { children: ReactNode }) {
  return <ReaderShell>
    <Suspense fallback={<span className="sr-only" role="status">Opening document…</span>}>{children}</Suspense>
  </ReaderShell>;
}
