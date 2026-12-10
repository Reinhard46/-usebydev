"use client";

import { useEffect, useState } from "react";
import { useAccountSession } from "../auth/client";
import { loadLegalData } from "./legal-data";
import type { TermsAcceptance } from "./legal-data";
import { workspaceDateFormatter } from "./workspace-region";

export const termsAcceptancePath = "/api/auth/workspace-legal/terms";

type AcceptanceState = {
  userId: string;
  digest: string;
  revision: number;
} & ({ result: TermsAcceptance; error?: never } | { error: string; result?: never });

export function useTermsAcceptance(digest: string | undefined, revision = 0) {
  const session = useAccountSession();
  const userId = session.data?.user.id;
  const [acceptance, setAcceptance] = useState<AcceptanceState>();

  useEffect(() => {
    if (!userId || !digest) return;
    const key = { userId, digest, revision };
    let request: AbortController | undefined;

    async function checkAcceptance() {
      request?.abort();
      const abort = new AbortController();
      request = abort;
      try {
        const result = await loadLegalData<TermsAcceptance>(termsAcceptancePath, "Could not check your terms acceptance.", { signal: abort.signal });
        if (abort.signal.aborted) return;
        if (result.digest !== digest) throw new Error("The terms have changed. Reload to review the current version.");
        setAcceptance((current) => (
          current?.userId === key.userId && current.digest === key.digest && current.revision === key.revision
          && current.result?.acceptedAt && !result.acceptedAt ? current : { ...key, result }
        ));
      } catch (error) {
        if (!abort.signal.aborted) {
          setAcceptance({ ...key, error: error instanceof Error ? error.message : "Could not check your terms acceptance." });
        }
      }
    }

    function refreshOnFocus() {
      if (document.visibilityState === "visible") void checkAcceptance();
    }

    void checkAcceptance();
    window.addEventListener("focus", refreshOnFocus);
    return () => {
      request?.abort();
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, [userId, digest, revision]);

  const current = acceptance?.userId === userId && acceptance?.digest === digest && acceptance?.revision === revision
    ? acceptance : undefined;
  const status = current?.result;

  return {
    userId,
    checkingSession: session.isPending,
    sessionError: session.error,
    refetchSession: session.refetch,
    status,
    error: current?.error,
    acceptedAt: status?.acceptedAt
      ? workspaceDateFormatter({ dateStyle: "medium", timeStyle: "short" }).format(new Date(status.acceptedAt))
      : undefined,
    recordAcceptance(result: TermsAcceptance) {
      if (userId && digest && result.digest === digest && result.acceptedAt) {
        setAcceptance({ userId, digest, revision, result });
      }
    },
  };
}
