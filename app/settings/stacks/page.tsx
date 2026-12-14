import type { Metadata } from "next";
import BuildWorkspace from "../../build/build-workspace";
import { settingsPageTitle } from "../settings-pages";

export const metadata: Metadata = { title: settingsPageTitle("stacks") };

export default function StacksPage() {
  return <BuildWorkspace initialSettingsPage="stacks" />;
}
