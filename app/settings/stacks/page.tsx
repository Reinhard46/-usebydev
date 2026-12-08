import type { Metadata } from "next";
import BuildWorkspace from "../../build/build-workspace";

export const metadata: Metadata = { title: "Stacks & Templates · usebydev.com" };

export default function StacksPage() {
  return <BuildWorkspace initialSettingsPage="stacks" />;
}
