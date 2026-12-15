"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useAccountSession } from "../auth/client";
import { accountChannel, notifyAccountTabs } from "../auth/account-events";
import { usernamePattern } from "./profile-details";
import type { ProfileDetails, ProfileSnapshot } from "./profile-details";

const endpoint = "/api/auth/workspace-profile";

export class UsernameTakenError extends Error {}

type UsernameCheck = { username: string; available?: boolean; suggestion?: string };

export function useUsernameAvailability(username: string) {
  const [check, setCheck] = useState<UsernameCheck>();
  const [attempt, setAttempt] = useState(0);
  const valid = usernamePattern.test(username);

  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(endpoint + "/username", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username }), signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const { available, suggestion } = await response.json();
        if (!controller.signal.aborted) setCheck({ username, available, suggestion });
      } catch {
        if (!controller.signal.aborted) setCheck({ username });
      }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [username, valid, attempt]);

  return {
    result: valid && check?.username === username ? check : undefined,
    recheckAfterConflict() {
      setCheck({ username, available: false });
      setAttempt(previous => previous + 1);
    },
  };
}

export function useWorkspaceProfile(viewingProfile: boolean) {
  const session = useAccountSession();
  const user = session.error ? undefined : session.data?.user;
  const userId = user?.id;
  const [snapshot, setSnapshot] = useState<ProfileSnapshot>();
  const [failed, setFailed] = useState(false);
  const [checking, setChecking] = useState(false);
  const generation = useRef(0);
  const lastRead = useRef(0);
  const current = !checking && userId && snapshot?.userId === userId ? snapshot : undefined;

  function accept(next: ProfileSnapshot) {
    lastRead.current = Date.now();
    setFailed(false);
    setSnapshot(previous => previous?.userId === next.userId && previous.revision >= next.revision ? previous : next);
  }

  async function checkAccount() {
    const request = ++generation.current;
    setSnapshot(undefined);
    setChecking(true);
    try {
      await session.refetch();
    } finally {
      if (request === generation.current) setChecking(false);
    }
  }

  async function refresh() {
    if (!userId || checking) return;
    const request = ++generation.current;
    setFailed(false);
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      if (request !== generation.current) return;
      if (response.status === 401) return void checkAccount();
      if (!response.ok) throw new Error();
      const next: ProfileSnapshot = await response.json();
      if (request !== generation.current) return;
      if (next.userId !== userId) return void checkAccount();
      accept(next);
    } catch {
      if (request === generation.current) setFailed(true);
    }
  }

  const reload = useEffectEvent(refresh);
  const securityChanged = useEffectEvent(() => session.refetch());
  const accountChanged = useEffectEvent(checkAccount);
  useEffect(() => {
    if (!userId) setSnapshot(undefined);
    else if (!checking) void reload();
  }, [userId, checking]);

  // Pick up changes made on other devices when returning to the editor.
  useEffect(() => {
    if (!viewingProfile) return;
    function checkForChanges() {
      if (!document.hidden && Date.now() - lastRead.current > 30_000) void reload();
    }
    if (lastRead.current) checkForChanges();
    document.addEventListener("visibilitychange", checkForChanges);
    return () => document.removeEventListener("visibilitychange", checkForChanges);
  }, [viewingProfile]);

  useEffect(() => {
    function sync(kind: string) {
      if (kind === "security") void securityChanged();
      if (kind === "identity") void accountChanged();
      if (kind === "profile") void reload();
    }
    function storage(event: StorageEvent) {
      if (event.key === "usebydev.account-event") sync(event.newValue?.split(":")[0] ?? "");
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) void accountChanged();
    }
    const channel = accountChannel();
    function message(event: MessageEvent) { sync(event.data); }
    channel?.addEventListener("message", message);
    window.addEventListener("storage", storage);
    window.addEventListener("pageshow", restore);
    return () => {
      generation.current++;
      channel?.removeEventListener("message", message);
      window.removeEventListener("storage", storage);
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  async function save(base: ProfileSnapshot, details: ProfileDetails, usernameMode = base.usernameMode) {
    if (!current || base.userId !== userId || current.revision !== base.revision) {
      throw new Error("This profile has changed. Reload the saved details before editing.");
    }
    const response = await fetch(endpoint + "/save", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, revision: base.revision, details, usernameMode }),
    }).catch(() => null);
    if (response?.status === 401) {
      void checkAccount();
      throw new Error("Please sign in again.");
    }
    if (response?.status === 409) {
      const error = await response.json().catch(() => null);
      if (error?.code === "USERNAME_TAKEN") throw new UsernameTakenError("That username is taken.");
      void refresh();
      throw new Error("This profile changed elsewhere. Reload the saved details before editing.");
    }
    if (!response?.ok) throw new Error("Couldn’t save your profile. Check your connection and try again.");
    const next: ProfileSnapshot = await response.json();
    if (next.userId !== userId) throw new Error("Please reload your profile.");
    accept(next);
    notifyAccountTabs("profile");
    if ([next.details.firstName, next.details.lastName].filter(Boolean).join(" ") !== user.name) {
      void session.refetch();
    }
    return next;
  }

  return { session, user: checking ? undefined : user, checking, current, failed, refresh, save };
}

export type WorkspaceProfileState = ReturnType<typeof useWorkspaceProfile>;
