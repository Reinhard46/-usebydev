// Free is the only available tier. A guest or a failed check cannot confirm
// an account's status, even though Free remains available either way.
export function planStatus(verified: boolean, signedIn: boolean) {
  return verified && signedIn ? "Active" : "Available";
}

export type PlanView = { compare: boolean; credits: boolean; pricing: boolean };

export function readPlanView(input: unknown, mode: string | null): PlanView {
  const saved = input && typeof input === "object" ? input as Partial<PlanView> : {};
  return {
    compare: mode === "compare" || (mode !== "overview" && saved.compare === true),
    credits: saved.credits === true,
    pricing: saved.pricing === true,
  };
}

export const freeFeatures = "Drafts, build plans, previews and backups";

// Proposed features for the design preview only. This list never grants access.
export const proposals = [
  {
    name: "Solo", kind: "solo", intro: "For developers building their own sites and apps.",
    features: ["Custom domains", "Automatic cloud backups", "Private preview links"],
    credits: "Personal",
  },
  {
    name: "Studio", kind: "studio", intro: "For small teams working together on client projects.",
    features: ["Shared project spaces", "Client feedback on previews", "Team permissions"],
    credits: "Shared",
  },
  {
    name: "Scale", kind: "scale", intro: "For organisations managing several teams and workspaces.",
    features: ["Centralised billing", "Usage reports by team", "Single sign-on"],
    credits: "By team",
  },
] as const;

export const comparisonRows = [
  { name: freeFeatures, from: 0 },
  ...proposals.flatMap((plan, index) => plan.features.map(name => ({ name, from: index + 1 }))),
];
