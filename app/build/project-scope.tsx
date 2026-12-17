"use client";

import { createContext, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useAccountSession } from "../auth/client";
import { projectAccess, type ProjectAccess } from "./project-access";
import { projectStore } from "./project-data";
import CloudBackup from "../studio/cloud-backup";
import { projectKeyFor } from "./project-storage";

const ProjectContext = createContext<ReturnType<typeof projectStore> | null>(null);

export default function ProjectScope({ children }: { children: ReactNode }) {
  const session = useAccountSession();
  const [previous, setPrevious] = useState<ProjectAccess>("checking");
  const access = projectAccess(previous, session);
  if (previous !== access) setPrevious(access);

  // Keep the keyed boundary for failures, sign-out and identity changes.
  const userId = access === "account" ? session.data!.user.id : null;
  const key = access === "account" || access === "guest" ? projectKeyFor(userId) : null;
  const store = useMemo(() => projectStore(key, userId), [key, userId]);
  if (access === "checking") return <p role="status" data-page-reload-pending>Checking your account…</p>;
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
