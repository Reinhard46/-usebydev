"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { accountChannel } from "../../auth/account-events";
import { projectsPath } from "../destinations";

type Access = "open" | "checking" | "unavailable" | "expired";

export default function DirectoryAccess({ account, children, destination = projectsPath, label = "Project directory" }: {
  account: string;
  destination?: string;
  label?: string;
  children: (expire: () => void, visible: boolean) => ReactNode;
}) {
  const [access, setAccess] = useState<Access>("open");
  const pending = useRef<AbortController | null>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const directory = useRef<HTMLDivElement>(null);

  // Discard the entire directory, including dialogs, search text and any file in memory.
  // Only a fresh visit through the server's owner check can mount it again.
  const expire = useCallback(() => {
    pending.current?.abort();
    previousFocus.current = null;
    setAccess("expired");
  }, []);

  const check = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch("/api/admin/projects?access=1", {
        cache: "no-store", signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (response.status === 401 || response.status === 403) return expire();
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (data?.account !== account) return expire();
      setAccess(state => state === "expired" ? state : "open");
    } catch {
      if (pending.current === controller) setAccess(state => state === "expired" ? state : "unavailable");
    } finally {
      window.clearTimeout(timeout);
      if (pending.current === controller) pending.current = null;
    }
  }, [account, expire]);

  const expired = access === "expired";
  useEffect(() => {
    if (expired) return;
    const channel = accountChannel();
    function changed(kind: unknown) {
      if (kind === "identity") expire();
      else if (kind === "sessions" || kind === "security") void check();
    }
    function message(event: MessageEvent) { changed(event.data); }
    function storage(event: StorageEvent) {
      if (event.key === "usebydev.account-event") changed(event.newValue?.split(":")[0]);
    }
    function conceal() {
      const element = document.activeElement;
      if (element instanceof HTMLElement && directory.current?.contains(element)) previousFocus.current = element;
      pending.current?.abort();
      pending.current = null;
      setAccess(state => state === "expired" ? state : "checking");
    }
    function resume() {
      if (!document.hidden) void check();
    }
    function visibility() {
      if (document.hidden) conceal();
      else resume();
    }
    function restored(event: PageTransitionEvent) {
      if (event.persisted) resume();
    }
    // A server-side revocation or a sign-out outside the app may send no tab
    // event. Only check the account, never refetch the directory on this timer.
    const timer = window.setInterval(() => {
      if (!pending.current && document.visibilityState === "visible") void check();
    }, 15000);
    channel?.addEventListener("message", message);
    window.addEventListener("storage", storage);
    window.addEventListener("focus", resume);
    window.addEventListener("pagehide", conceal);
    window.addEventListener("pageshow", restored);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      pending.current?.abort();
      pending.current = null;
      window.clearInterval(timer);
      channel?.removeEventListener("message", message);
      window.removeEventListener("storage", storage);
      window.removeEventListener("focus", resume);
      window.removeEventListener("pagehide", conceal);
      window.removeEventListener("pageshow", restored);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [expired, check, expire]);

  useLayoutEffect(() => {
    if (access !== "open") return;
    if (document.activeElement === document.body && previousFocus.current?.isConnected) {
      previousFocus.current.focus({ preventScroll: true });
    }
    previousFocus.current = null;
  }, [access]);

  if (expired) return <section className="pj" aria-label={label}>
    <div className="pj-empty" role="status">
      <h2>Owner sign-in required</h2>
      <a href={destination}>Sign in again</a>
    </div>
  </section>;

  return <div className="pj-access">
    <div ref={directory} className={access === "open" ? undefined : "pj-concealed"}>
      {children(expire, access === "open")}
    </div>
    {access !== "open" && <div className="pj pj-access-message" role="status">
      {access === "checking" ? "Checking access…" : <>
        <span>Couldn’t verify access. Check your connection and try again.</span>
        <button onClick={() => { setAccess("checking"); void check(); }}>Retry</button>
      </>}
    </div>}
  </div>;
}
