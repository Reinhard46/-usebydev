"use client";

import { useCallback } from "react";
import DirectoryAccess from "../projects/directory-access";
import "../projects/projects.css";
import { deploymentsPath } from "../destinations";
import Deployments from "./deployments";
import { call } from "../../studio/client";
import { Issue } from "../../studio/model";
import type { RetryResult } from "./actions";
import type { Deployment } from "./model";

export default function OwnerDeployments({ account }: { account: string }) {
  const load = useCallback(async (signal: AbortSignal): Promise<Deployment[] | null> => {
    const response = await fetch("/api/admin/deployments", { signal, cache: "no-store" });
    if (response.status === 401 || response.status === 403) return null;
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (data.account !== account) return null;
    if (!Array.isArray(data.deployments)) throw new Error();
    return data.deployments;
  }, [account]);
  const retry = useCallback(async (item: Deployment): Promise<RetryResult> => {
    try {
      if (item.restore) {
        const { source, current } = item.restore;
        await call(account, "restoreRelease", { source, current });
      } else if (item.retry) {
        const { site, version } = item.retry;
        await call(account, "publish", { id: site, version, retryOf: item.id });
      } else return "changed";
      return "published";
    } catch (error) {
      if (error instanceof Issue && (error.status === 401 || error.status === 403)) return "denied";
      if (error instanceof Issue && (error.status === 404 || error.status === 409)) return "changed";
      return "failed";
    }
  }, [account]);

  return <DirectoryAccess account={account} destination={deploymentsPath} label="Deployments">
    {(expire, visible) => <Deployments load={load} retry={retry} expire={expire} visible={visible} />}
  </DirectoryAccess>;
}
