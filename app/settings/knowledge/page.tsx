import BuildWorkspace from "../../build/build-workspace";
import { settingsPageTitle } from "../settings-pages";

export const metadata = { title: settingsPageTitle("knowledge") };

export default async function KnowledgePage({ searchParams }: {
  searchParams: Promise<{ project?: string | string[]; mode?: string | string[] }>;
}) {
  const { project, mode } = await searchParams;
  return <BuildWorkspace initialSettingsPage="knowledge" knowledgeProjectId={typeof project === "string" ? project : undefined}
    addKnowledge={mode === "add"} />;
}
