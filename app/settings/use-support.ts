import { useCallback, useEffect, useRef, useState } from "react";
import { combineThread, readConversation, readInbox } from "./support-data";
import type { SupportInbox, SupportThread } from "./support-data";

const endpoint = "/api/auth/workspace-support";
class MissingTicket extends Error {}

export function useSupportRequest(account: string | undefined, block: () => void) {
  return useCallback(async (path: string, options: { body?: object; signal?: AbortSignal; version?: string } = {}) => {
    if (!account) throw new Error("Sign in to use Support.");
    const { body, signal, version } = options;
    let response: Response;
    try {
      response = await fetch(endpoint + path, {
        cache: "no-store", signal,
        headers: {
          "X-Support-Account": account,
          ...(body && { "Content-Type": "application/json" }),
          ...(version && { "X-Support-Version": version }),
        },
        ...(body && { method: "POST", body: JSON.stringify({ ...body, accountId: account }) }),
      });
    } catch {
      throw new Error("Connection interrupted. Check your connection and retry.");
    }
    const result = await response.json().catch(() => null);
    if (signal?.aborted) throw new Error("Request cancelled.");
    if (response.status === 401 || response.status === 403 || (response.ok && result?.accountId !== account)) {
      block();
      throw new Error("Your account needs to be verified again.");
    }
    if (response.status === 404) throw new MissingTicket("This ticket is no longer available.");
    if (response.status === 409) throw new Error("This ticket has been resolved. Reopen it before replying.");
    if (!response.ok || !result) throw new Error("Support couldn’t complete that request. Try again.");
    return result;
  }, [account, block]);
}

type RequestSupport = ReturnType<typeof useSupportRequest>;
type Snapshot<T> = { path: string; data: T; updatedAt: Date };
type Resource = SupportInbox | SupportThread;

export function useSupportResource<T extends Resource>(request: RequestSupport, path: string | undefined, revision: number, ticketId?: string) {
  const [snapshot, setSnapshot] = useState<Snapshot<T>>();
  const current = useRef<Snapshot<T> | undefined>(undefined);
  const [error, setError] = useState<{ path: string; message: string }>();
  const [olderPending, setOlderPending] = useState(false);
  const [olderError, setOlderError] = useState<string>();
  const generation = useRef(0);

  const replace = useCallback((key: string, incoming: T, older = false) => {
    // A write can finish while another page is loading. Merge into the most recent snapshot.
    const prior = current.current?.path === key ? current.current.data : undefined;
    const data = prior && "messages" in prior && "messages" in incoming
      ? combineThread(prior, incoming, older) as T : incoming;
    const value = { path: key, data, updatedAt: new Date() };
    current.current = value;
    setSnapshot(value);
    if (older || !prior) setOlderError(undefined);
    if (!older) setError(undefined);
  }, []);

  useEffect(() => {
    const token = ++generation.current;
    setOlderPending(false);
    if (path === undefined) {
      current.current = undefined;
      setSnapshot(undefined);
      setOlderError(undefined);
      setError(undefined);
      return;
    }
    const key = path;
    const controller = new AbortController();
    let loading = false;
    async function load() {
      if (loading || generation.current !== token) return;
      loading = true;
      try {
        let more: boolean;
        do {
          more = false;
          const prior = current.current?.path === key ? current.current.data : undefined;
          const lastId = prior && "messages" in prior ? prior.messages.at(-1)?.id : undefined;
          const data = await request(key + (lastId ? "&after=" + lastId : ""), {
            signal: controller.signal, version: prior && "version" in prior ? prior.version : undefined,
          });
          if (generation.current !== token || controller.signal.aborted) return;
          if (ticketId) {
            const next = readConversation(data, ticketId);
            replace(key, next as T);
            more = next.newer && !!next.messages.length;
          } else {
            replace(key, data.unchanged && prior ? prior : readInbox(data) as T);
          }
        } while (more);
      } catch (err) {
        if (generation.current !== token || controller.signal.aborted) return;
        if (err instanceof MissingTicket) {
          current.current = undefined;
          setSnapshot(undefined);
        }
        setError({ path: key, message: err instanceof Error ? err.message : "Could not refresh Support." });
      } finally {
        loading = false;
      }
    }
    function refresh() { if (!document.hidden) void load(); }
    void load();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      generation.current++;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [path, request, revision, replace, ticketId]);

  async function earlier() {
    const previous = current.current;
    if (!ticketId || !path || previous?.path !== path || !("messages" in previous.data)
      || !previous.data.older || !previous.data.messages.length || olderPending) return;
    const token = generation.current;
    setOlderPending(true);
    try {
      const data = await request(path + "&before=" + previous.data.messages[0].id);
      const active = current.current;
      if (token !== generation.current || !active || !("messages" in active.data)) return;
      replace(path, readConversation(data, ticketId) as T, true);
    } catch (err) {
      if (token === generation.current) {
        if (err instanceof MissingTicket) {
          current.current = undefined;
          setSnapshot(undefined);
          setError({ path, message: err.message });
        } else {
          // A successful poll for new messages cannot resolve a failed history request.
          setOlderError(path);
        }
      }
    } finally {
      if (token === generation.current) setOlderPending(false);
    }
  }

  return {
    snapshot: snapshot?.path === path ? snapshot : undefined,
    error: error?.path === path ? error?.message : undefined,
    hasTeamInbox: !!snapshot && "teamTickets" in snapshot.data && !!snapshot.data.teamTickets,
    olderFailed: !!path && olderError === path,
    replace, earlier, olderPending,
  };
}
