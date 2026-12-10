"use client";

import { useEffect, useState } from "react";
import { useAccountSession } from "../auth/client";
import { loadLegalData } from "./legal-data";
import type { TermsAcceptance } from "./legal-data";
import { workspaceDateFormatter } from "./workspace-region";

export const termsAcceptancePath = "/api/auth/workspace-legal/terms";

export function useTermsAcceptance(digest: string | undefined, revision = 0) {
  const session = useAccountSession();
  const userId = session.data?.user.id;
  const [acceptance, setAcceptance] = useState<{ userId: string; revision: number; result: TermsAcceptance }>();
  const [failure, setFailure] = useState<{ userId: string; revision: number; digest: string; message: string }>();

  useEffect(() => {
    if (!userId || !digest) return;
    const abort = new AbortController();
    loadLegalData<TermsAcceptance>(termsAcceptancePath, "Could not check your terms acceptance.", { signal: abort.signal })
      .then((result) => {
        if (abort.signal.aborted) return;
        if (result.digest !== digest) throw new Error("The terms have changed. Reload to review the current version.");
        setAcceptance({ userId, revision, result });
      })
      .catch((error: Error) => {
        if (!abort.signal.aborted) setFailure({ userId, revision, digest, message: error.message });
      });
    return () => abort.abort();
  }, [userId, digest, revision]);

  const status = acceptance && acceptance.userId === userId && acceptance.revision === revision
    && acceptance.result.digest === digest ? acceptance.result : undefined;
  const error = failure && failure.userId === userId && failure.revision === revision && failure.digest === digest
    ? failure.message : "";

  return {
    userId,
    checkingSession: session.isPending,
    status,
    error,
    acceptedAt: status?.acceptedAt
      ? workspaceDateFormatter({ dateStyle: "medium", timeStyle: "short" }).format(new Date(status.acceptedAt))
      : undefined,
    recordAcceptance(result: TermsAcceptance) {
      if (userId && result.digest === digest) setAcceptance({ userId, revision, result });
    },
  };
}
