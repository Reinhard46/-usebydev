import { notFound } from "next/navigation";
import BuildWorkspace from "../../build/build-workspace";
import { settingsPageLabels, settingsPageTitle } from "../settings-pages";
import type { SettingsPage } from "../settings-pages";

const standaloneSections: SettingsPage[] = ["knowledge", "stacks", "deployment"];
const sections = (Object.keys(settingsPageLabels) as SettingsPage[]).filter((section) => !standaloneSections.includes(section));
type Props = { params: Promise<{ section: string }> };

export function generateStaticParams() {
  return sections.map((section) => ({ section }));
}

export const dynamicParams = false;

async function getSection(params: Props["params"]) {
  const { section } = await params;
  const page = sections.find((value) => value === section);
  if (!page) notFound();
  return page;
}

export async function generateMetadata({ params }: Props) {
  return { title: settingsPageTitle(await getSection(params)) };
}

export default async function WorkspaceSettingsPage({ params }: Props) {
  return <BuildWorkspace initialSettingsPage={await getSection(params)} />;
}
