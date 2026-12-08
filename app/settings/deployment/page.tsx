import type { Metadata } from "next";
import BuildWorkspace from "../../build/build-workspace";

export const metadata: Metadata = { title: "Deployment settings · usebydev.com" };

export default function DeploymentPage() {
  return <BuildWorkspace initialSettingsPage="deployment" />;
}
