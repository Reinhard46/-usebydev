"use client";

import { createContext, useContext, useMemo } from "react";
import type { ReactNode } from "react";
import { useAccountSession } from "../auth/client";
import { projectStore } from "./project-data";
import { projectKeyFor } from "./project-storage";

const ProjectContext = createContext<ReturnType<typeof projectStore> | null>(null);

export default function ProjectScope({ children }: { children: ReactNode }) {
  const session = useAccountSession();
  const userId = session.data?.user.id ?? null;
  const waiting = session.isPending && !userId;
  const store = useMemo(() => projectStore(session.error || waiting ? null : projectKeyFor(userId), userId),
    [userId, session.error, waiting]);
  if (waiting) return <p role="status">Checking your account…</p>;
  return <ProjectContext.Provider value={store} key={store.projectStorageKey ?? "unavailable"}>
    {children}
  </ProjectContext.Provider>;
}

export function useProjectStorage() {
  const value = useContext(ProjectContext);
  if (!value) throw new Error("Projects need a workspace.");
  return value;
}
