export type SupportTopic = "problem" | "feature";

export function suggestedSubject(topic: unknown): string {
  if (topic === "problem") return "Problem report";
  if (topic === "feature") return "Feature suggestion";
  return "";
}

export type AboutView = Record<"system" | "history" | SupportTopic, boolean>;

export function readAboutView(value: unknown): AboutView {
  const view = value as Partial<AboutView> | null;
  return {
    system: view?.system === true,
    history: view?.history === true,
    problem: view?.problem === true,
    feature: view?.feature === true,
  };
}

type Release = {
  date: string;
  changes: { page: "plans" | "billing" | "region" | "source-control" | "stacks" | "skills"; text: string }[];
};

// Add user-facing changes here when a release ships. A rebuild alone is not a release.
const releases: Release[] = [
  { date: "2026-12-16", changes: [
    { page: "plans", text: "Keep your comparison open when you return." },
    { page: "billing", text: "Keep your project list expanded in this tab." },
    { page: "region", text: "Preview how your date and time settings look." },
  ] },
  { date: "2026-12-14", changes: [
    { page: "plans", text: "Compare Free with plans under consideration." },
    { page: "billing", text: "Check project usage and billing alerts." },
    { page: "region", text: "Search languages and view time zone offsets." },
    { page: "source-control", text: "Manage GitHub repository links for each project." },
    { page: "stacks", text: "Choose a platform preset." },
    { page: "skills", text: "Turn individual project skills on or off." },
  ] },
];

export function releaseNotes(entries: readonly Release[] = releases) {
  const [latest, ...history] = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  return { latest, history };
}
