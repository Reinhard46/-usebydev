"use client";

import { useCallback, useLayoutEffect, useState } from "react";
import { defaultWorkspaceRegion, readWorkspaceRegion, watchWorkspaceRegion, type RegionSnapshot } from "./workspace-region";

export function useWorkspaceRegion() {
  const [snapshot, setSnapshot] = useState<RegionSnapshot>({ preferences: defaultWorkspaceRegion });
  const refresh = useCallback(() => {
    const next = readWorkspaceRegion();
    setSnapshot(previous => next.issue ? { ...previous, issue: next.issue } : next);
    return next;
  }, []);

  useLayoutEffect(() => {
    const stop = watchWorkspaceRegion(refresh);
    refresh();
    return stop;
  }, [refresh]);

  return { ...snapshot, refresh };
}
