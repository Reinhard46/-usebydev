import { Suspense, type ReactNode } from "react";

export default function LegalLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<span className="sr-only" role="status">Opening document…</span>}>{children}</Suspense>;
}
