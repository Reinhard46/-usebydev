"use client";

import { useEffect, useState } from "react";
import AppSelect from "../../ui/app-select";
import { deploymentTargetKey, deploymentTargets, isDeploymentTarget, loadDeploymentTarget } from "./preferences";
import type { DeploymentTarget } from "./preferences";

export default function DeploymentTargetSetting() {
  const [target, setTarget] = useState<DeploymentTarget>();
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    setTarget(loadDeploymentTarget());
    function syncTarget(event: StorageEvent) {
      if (event.key !== deploymentTargetKey && event.key !== null) return;
      setTarget(loadDeploymentTarget());
      setFeedback("");
    }

    window.addEventListener("storage", syncTarget);
    return () => window.removeEventListener("storage", syncTarget);
  }, []);

  function changeTarget(value: string) {
    if (!isDeploymentTarget(value)) return;
    try {
      localStorage.setItem(deploymentTargetKey, value);
      setTarget(value);
      setFeedback("Saved for new website builds.");
    } catch {
      setFeedback("This browser couldn’t save the preference.");
    }
  }

  return <div className="settings-detail-field">
    <div>
      <label htmlFor="deployment-target">Target</label>
      <span role="status" className="settings-detail-feedback">{feedback}</span>
    </div>
    <div className="settings-detail-select deployment-target-select">
      <AppSelect id="deployment-target" label="Deployment target" value={target ?? ""} disabled={target === undefined}
        describedBy="deployment-target-description" onChange={changeTarget} options={[
          ...(target === undefined ? [{ value: "", label: "Loading preference…" }] : []),
          ...Object.entries(deploymentTargets).map(([value, label]) => ({ value, label })),
        ]} />
    </div>
  </div>;
}
