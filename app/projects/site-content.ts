import { getBriefType } from "../build/brief-checklist";
import type { DemoTurn } from "../build/demo-chat";

export type SiteContent = {
  template: "vehicles" | "salon" | "booking" | "shop" | "general";
  title?: string;
  summary?: string;
  outline?: string[];
};

export function siteContent(name: string, plan: Pick<DemoTurn, "brief" | "sections">): SiteContent {
  const type = getBriefType(plan.brief);
  return {
    template: type === "booking" && /\b(salon|barber|hair)\b/i.test(plan.brief) ? "salon" : type,
    title: name,
    summary: plan.brief.split("\n")[0],
    outline: plan.sections.find(({ title }) => title === "First version")?.items ?? [],
  };
}

export function parseSiteContent(input: unknown): SiteContent | undefined {
  if (!input || typeof input !== "object" || !("template" in input)) return;
  const { template } = input;
  const legacyTemplate = template === "vehicles" || template === "salon" || template === "booking";
  if (!legacyTemplate && template !== "shop" && template !== "general") return;
  const { title, summary, outline } = input as Partial<SiteContent>;
  // Earlier publications only saved the selected template.
  if (legacyTemplate && title === undefined) return { template };
  if (typeof title !== "string" || !title.trim() || title.length > 200 || typeof summary !== "string" || summary.length > 4000) return;
  if (!Array.isArray(outline) || outline.length > 20 || !outline.every((item) => typeof item === "string" && item.length <= 1000)) return;
  return { template, title, summary, outline };
}

export function siteTitle(site: SiteContent) {
  if (site.title) return site.title;
  if (site.template === "vehicles") return "Overlook Motor Co.";
  if (site.template === "salon") return "Form & Finish";
  if (site.template === "booking") return "Appointment desk";
  return "Website";
}

export function siteDescription(site: SiteContent) {
  if (site.summary !== undefined) return site.summary;
  switch (site.template) {
    case "vehicles": return "Explore a sample collection of cars for city streets, long drives, and everything in between.";
    case "salon": return "Book a cut, colour consultation, or styling appointment at Form & Finish.";
    case "booking": return "Find a service and select a time in the booking preview.";
    default: return "";
  }
}

export function siteSections(site: SiteContent) {
  const section = site.template === "vehicles" ? "Collection" : site.template === "booking" || site.template === "salon" ? "Services" : "Outline";
  return [
    { id: "", name: "Home" },
    { id: "intro", name: "Introduction" },
    { id: section.toLowerCase(), name: section },
  ];
}
