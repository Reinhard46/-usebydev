export const themes = ["cleaning", "salon", "studio", "trades"] as const;
export type Theme = typeof themes[number];
export type Site = {
  theme: Theme;
  name: string;
  heading: string;
  summary: string;
  services: string[];
  area: string;
  phone?: string;
  action: string;
  accent: string;
};
export type Role = "owner" | "editor" | "viewer";
export type Design = { id: string; version: number; site: Site; live: number | null; role: Role; listed: boolean };
export type Lead = { id: string; name: string; email: string; message: string; created: number; status: string };
export type Member = { email: string; access: "editor" | "viewer" };
export type Entry = { id: string; site: Site; stars: number; liked: boolean };
export type Usage = { versions: number; bytes: number; sites: number; published: number };
export type BackupInfo = { id: string; name: string; version: number; updated: number; digest: string };
export type Overview = { designs: Design[]; backups: BackupInfo[]; gallery: Entry[]; usage: Usage; admin: boolean };
export type AdminReport = { accounts: number; websites: number; published: number; enquiries: number; customers: { id: string; status: string; name: string; sites: number; joins: number }[] };

export class Issue extends Error {
  readonly status: number;
  constructor(message: string, status = 400) { super(message); this.status=status; }
}

export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Issue("Invalid request.");
  return value as Record<string, unknown>;
}
export function field(value: unknown, max = 128, label = "field") {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    throw new Issue("Check the " + label + " (1–" + max + " characters).");
  return value.trim();
}
export function identifier(value: unknown) {
  const id = field(value);
  if (!/^[a-z0-9_-]+$/i.test(id)) throw new Issue("Invalid identifier.");
  return id;
}
export function readSite(raw: unknown): Site {
  const data = record(raw);
  const theme = data.theme as Theme;
  if (!themes.includes(theme)) throw new Issue("Choose a website template.");
  if (!Array.isArray(data.services) || !data.services.length || data.services.length > 8)
    throw new Issue("Add between one and eight services.");
  const phone = data.phone ? field(data.phone,30,"public phone number") : "";
  if (phone && !/^[+()0-9 .-]+$/.test(phone)) throw new Issue("Check the public phone number.");
  const accent = field(data.accent, 7);
  if (!/^#[a-f0-9]{6}$/i.test(accent)) throw new Issue("Choose a valid colour.");
  return {
    theme, accent, ...(phone ? {phone} : {}), name: field(data.name, 70, "business name"), heading: field(data.heading, 130, "headline"),
    summary: field(data.summary, 600, "introduction"), area: field(data.area, 100, "service area"),
    action: field(data.action, 48, "button"), services: data.services.map(item => field(item, 100, "service")),
  };
}

export const examples: Record<Theme, Site> = {
  cleaning: { theme: "cleaning", name: "Fern & Field", heading: "Come home to a clean house.", summary: "Choose a regular clean or a one-off visit. Tell us about your home and we’ll send a personal estimate.", services: ["Regular cleaning", "Deep cleaning", "End of tenancy"], area: "Local appointments", action: "Request a quote", accent: "#216859" },
  salon: { theme: "salon", name: "Studio Willow", heading: "A cut that feels like you.", summary: "Tell us your style, preferred time and any questions. We’ll be in touch to plan your appointment.", services: ["Cut and finish", "Colour consultation", "Occasion styling"], area: "By appointment", action: "Request a booking", accent: "#8b455f" },
  studio: { theme: "studio", name: "Forma", heading: "Make your next project stand out.", summary: "Bring us your idea. We’ll help you shape a clear identity and a website that fits.", services: ["Creative direction", "Brand identity", "Web design"], area: "Available remotely", action: "Start a project", accent: "#334c9b" },
  trades: { theme: "trades", name: "Oak & Beam", heading: "Practical help for your home.", summary: "Send us a description of the job and where you’re based. We’ll contact you to arrange a visit.", services: ["Home repairs", "Installation", "Maintenance"], area: "Local service", action: "Ask for an estimate", accent: "#934628" },
};
export function fromBrief(brief: string, template?: Theme): Site {
  const theme = template ?? (/clean|housekeep/i.test(brief) ? "cleaning" : /hair|salon|barber|spa\b/i.test(brief) ? "salon" : /repair|plumb|build(er|ing)|roof|electric/i.test(brief) ? "trades" : "studio");
  const site = examples[theme];
  const name = brief.match(/(?:called|named|business name[: ]+)\s*["“]?([^,"”.\n]{1,70}?)(?=\s+(?:in|with|for|based|offering)\b|[,"”.\n]|$)/i)?.[1];
  const area = brief.match(/(?: in |based in |serving )([\p{L} -]{2,80}?)(?=\s+(?:with|and|called|for|offering)\b|[,."\n]|$)/iu)?.[1];
  const services = brief.match(/(?:offering|services:|providing)\s+([^.!\n]+)/i)?.[1].split(/,|\s+and\s+/).map(s => s.trim()).filter(Boolean).slice(0,8);
  return { ...site, name: name?.trim() || site.name, area: area || site.area, services: services?.length ? services : site.services };
}
export function ink(colour: string) {
  const [r,g,b] = [1,3,5].map(index => parseInt(colour.slice(index,index+2),16)/255)
    .map(n => n <= .04045 ? n/12.92 : ((n+.055)/1.055)**2.4);
  return .2126*r+.7152*g+.0722*b > .179 ? "#101216" : "#ffffff";
}
