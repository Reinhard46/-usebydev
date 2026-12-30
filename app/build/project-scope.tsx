"use client";

import { createContext, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useAccountSession } from "../auth/client";
import { projectAccess, type ProjectAccess } from "./project-access";
import { projectStore } from "./project-data";
import "../auth/auth.css";
import CloudBackup from "../studio/cloud-backup";
import { projectKeyFor } from "./project-storage";

const ProjectContext = createContext<ReturnType<typeof projectStore> | null>(null);

export default function ProjectScope({ children }: { children: ReactNode }) {
  const session = useAccountSession();
  const pathname = usePathname();
  // These informational views already handle a failed recheck with an empty
  // store. Keep their retry controls, focus and scroll restoration intact.
  const infoView = pathname === "/settings/plans" || pathname === "/settings/about";
  const [previous, setPrevious] = useState<ProjectAccess>("checking");
  const access = projectAccess(previous, session);
  if (previous !== access) setPrevious(access);

  // Keep the keyed boundary for failures, sign-out and identity changes.
  const userId = access === "account" && session.data?.user.emailVerified ? session.data.user.id : null;
  const key = userId ? projectKeyFor(userId) : null;
  const store = useMemo(() => projectStore(key, userId), [key, userId]);
  if (access === "checking") return <p role="status" data-page-reload-pending>Checking your account…</p>;
  if (access === "unavailable" && !infoView) return <main className="auth-screen">
    <section className="auth-screen-card" role="alert">
      <p>We couldn’t check your session. Your saved work is still here.</p>
      <button type="button" className="secondary" disabled={session.isRefetching} onClick={() => void session.refetch()}>Retry</button>
    </section>
  </main>;
  if (!userId && access !== "unavailable") return <main className="auth-screen">
    <section className="auth-screen-card">
      <h1>{session.data ? "Verify your email" : "Sign in to continue"}</h1>
      <p><a href={session.data ? "/verify-email" : "/login?next=/build"}>Continue to your account</a></p>
    </section>
  </main>;
  return <ProjectContext.Provider value={store} key={store.projectStorageKey ?? "unavailable"}>
    {userId && key && <CloudBackup account={userId} storageKey={key} />}
    {children}
  </ProjectContext.Provider>;
}

export function useProjectStorage() {
  const value = useContext(ProjectContext);
  if (!value) throw new Error("Projects need a workspace.");
  return value;
}
