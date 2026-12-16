"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAccountSession } from "../auth/client";
import { LegalRequestError, loadLegalData, readAcceptance } from "./legal-data";
import type { TermsAcceptance } from "./legal-data";
import { workspaceDateFormatter } from "./workspace-region";

const path = "/api/auth/workspace-legal/terms";
type State = {
  userId: string;
  digest: string;
  revision: number;
  result?: TermsAcceptance;
  error?: string;
  saving?: boolean;
};

export function useTermsAcceptance(digest: string | undefined, revision = 0) {
  const session = useAccountSession();
  const userId = session.data?.user.id;
  const [state, setState] = useState<State>();
  const active = useRef<AbortController | null>(null);
  const saving = useRef(false);

  const request = useCallback(async (submit = false) => {
    if (!userId || !digest || saving.current) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    const key = { userId, digest, revision };
    const headers = { "X-Legal-Account": userId };
    const read = async () => readAcceptance(
      await loadLegalData(path, "Could not check your terms acceptance.", { headers, signal }), userId, digest,
    );

    async function record() {
      try {
        const response = await loadLegalData(path, "Could not confirm acceptance.", {
          method: "POST", headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ digest }), signal,
        });
        const result = readAcceptance(response, key.userId, key.digest);
        if (result.acceptedAt) return result;
      } catch (error) {
        if (signal.aborted || (error instanceof LegalRequestError && error.status < 500)) throw error;
      }
      // A reply can be lost after the database commit. Never repeat the write automatically.
      const confirmed = await read();
      if (!confirmed.acceptedAt) throw new Error("Acceptance was not recorded. Reload to review the terms again.");
      return confirmed;
    }

    if (submit) {
      saving.current = true;
      setState({ ...key, saving: true });
    }
    try {
      const result = await (submit ? record() : read());
      if (!signal.aborted) setState({ ...key, result });
    } catch (error) {
      if (!signal.aborted) setState({ ...key, error: error instanceof Error ? error.message : "Check your account and try again." });
    } finally {
      if (active.current === controller) saving.current = false;
    }
  }, [userId, digest, revision]);

  useEffect(() => {
    function check() { if (!document.hidden) void request(); }
    void request();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      active.current?.abort();
      saving.current = false;
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [request]);

  const current = state?.userId === userId && state?.digest === digest && state?.revision === revision
    ? state : undefined;
  const status = current?.result;
  return {
    userId, checkingSession: session.isPending, sessionError: session.error, refetchSession: session.refetch,
    status, error: current?.error, saving: current?.saving, refresh: request,
    submit() {
      if (status && !status.acceptedAt && !session.error && !session.isPending) void request(true);
    },
    acceptedAt: status?.acceptedAt
      ? workspaceDateFormatter({ dateStyle: "medium", timeStyle: "short" }).format(new Date(status.acceptedAt))
      : undefined,
  };
}
