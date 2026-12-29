export const blockContainers = new Set("article aside blockquote body dd details dialog div fieldset figcaption figure footer form header li main nav search section td th".split(" "));
export const inlineContainers = new Set("a b button em i label legend mark small span strong summary".split(" "));
export const structuredContainers = new Set("menu ol table tbody tfoot thead tr ul".split(" "));
const inlineEditTags = "h1, h2, h3, h4, h5, h6, p, li, blockquote, figcaption, dt, dd, span, strong, em, small, b, i, mark";
export const clickToTypeTags = `a, button:not([data-website-time]), ${inlineEditTags}`;
export const textTags = `a, button, ${inlineEditTags}`;
export const selectableTags = [...new Set([
  ...textTags.split(", "), ...blockContainers, ...inlineContainers, ...structuredContainers,
  ..."address audio canvas caption code data dl hr iframe img input meter output picture pre progress select svg textarea time video".split(" "),
  "[data-select-label]",
])].filter((tag) => tag !== "body").join(", ");
export const inlineTags = new Set("a abbr b bdi bdo br cite code del em i ins kbd mark q s samp small span strong sub sup time u var wbr".split(" "));
export const maxSelectionText = 4000;
export const maxRichTextLength = maxSelectionText * 12;

export const bookingSiteSelector = '.project-demo-site[data-demo="booking"]';
export const bookingPanelSelector = ".preview-booking-panel";
export const bookingSectionSelector = '#services, [data-website-jump="services"]';
export const jumpTargetSelector = "[data-website-jump], a[href^='#']";
export const actionLabelAttribute = "data-website-action-label";
export type BookingArea = "services" | "times";

export type PreviewCaret = { run: number; offset: number };
export const originalStyleAttribute = "data-usebydev-original-style";
export type PreviewStyle = { family: string; size: string; colours: string[]; hasOverrides: boolean };
export type PreviewSelection = { path: string; label: string; scroll: number; tag: string; editable: boolean; hasParent: boolean; allowsInside: boolean; booking?: BookingArea; jump?: string; href?: string; caret?: PreviewCaret; style?: PreviewStyle };
export type SelectionEvent = "hover" | "pick" | "edit" | "exit" | "undo" | "redo" | "replace" | "crop";
export type SelectionTarget = { item: PreviewSelection; edit: boolean };
export type TextControl =
  | { kind: "format"; command: "bold" | "italic" | "underline" }
  | { kind: "link"; href: string }
  | { kind: "select-parent" }
  | { kind: "done"; jump?: string };
export type TextEditorEvent =
  | { kind: "ready" }
  | { kind: "cancel" }
  | { kind: "error"; message: string }
  | { kind: "done"; markup: string; href?: string; label?: string; changed: boolean; next?: SelectionTarget; jump?: string };
export type SectionTemplateChange = {
  kind: "add-section";
  id: string;
  position: "above" | "below";
  heading: string;
  description: string;
  useTheme: boolean;
  content: { type: "intro"; image: string; alt: string }
    | { type: "publications"; entries: { title: string; href: string }[] }
    | { type: "contact"; label: string; href: string };
};
export type ElementStyleChange = {
  kind: "style";
  family?: keyof typeof fontFamilies;
  size?: number;
  lineHeight?: number;
  spacing?: number;
  weight?: 400 | 600 | 700;
  align?: "left" | "center" | "right";
  color?: string;
  background?: string;
  reset?: boolean;
};

export type SelectionChange =
  | import("./website-media-data").MediaChange
  | { kind: "remove" | "duplicate" }
  | { kind: "rich-text"; markup: string; href?: string }
  | { kind: "add"; text: string; tag: "p" | "h3" | "blockquote"; inside?: boolean }
  | { kind: "add-service"; name: string; description: string; duration: string }
  | { kind: "add-time"; time: string }
  | SectionTemplateChange
  | ElementStyleChange
  | { kind: "effect"; shadow: "none" | "soft" | "deep" | "glow" };

export function templateAddress(value: string, use: "image" | "link" | "contact") {
  try {
    const url = new URL(value.trim());
    if (url.username || url.password) return;
    if (url.protocol === "https:" || (use !== "image" && url.protocol === "http:")) return url;
    if (use === "contact" && url.protocol === "mailto:" && url.pathname.includes("@")) return url;
  } catch {
    // The editor shows an error for an invalid address.
  }
}

export const fontFamilies = { inherit: "inherit", georgia: 'Georgia, "Times New Roman", serif', arial: "Arial, sans-serif", verdana: "Verdana, sans-serif", sans: "system-ui, sans-serif", mono: "ui-monospace, monospace" };

export function styleHex(value: string) {
  const hex = value.trim().replace(/^#/, "");
  if (/^(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex)) return `#${hex.toLowerCase()}`;
}
export const shadows = {
  none: "none",
  soft: "0 8px 24px rgba(12, 24, 39, .18)",
  deep: "0 14px 34px rgba(12, 24, 39, .32)",
  glow: "0 0 20px rgba(50, 135, 230, .42)",
};

export function safePreviewLink(value: string) {
  const trimmed = value.trim();
  if (!trimmed || /[\x00-\x1f\x7f]/.test(trimmed)) return;
  try {
    const url = new URL(trimmed, "https://website.invalid/");
    if (["https:", "http:", "mailto:", "tel:"].includes(url.protocol)) return trimmed;
  } catch {
    // Ignore invalid addresses.
  }
}

const elementNames: Record<string, string> = {
  a: "Link", article: "Article", aside: "Sidebar", b: "Text", blockquote: "Quote", button: "Button", dd: "Description", div: "Container", dt: "Term",
  em: "Text", fieldset: "Field group", figcaption: "Caption", figure: "Figure", footer: "Footer", form: "Form", header: "Header", i: "Text",
  img: "Image", input: "Input", label: "Label", li: "List item", main: "Main content", mark: "Text", nav: "Navigation", ol: "List", p: "Paragraph",
  section: "Section", select: "Select field", small: "Text", span: "Text", strong: "Text", svg: "Graphic", table: "Table", td: "Cell", th: "Header cell",
  textarea: "Text area", tr: "Row", ul: "List", video: "Video",
};

export function canAddInside(tag: string, className = "") {
  return (blockContainers.has(tag) || inlineContainers.has(tag) || structuredContainers.has(tag))
    && !className.split(/\s+/).includes("preview-site-photo");
}

export function selectionElementName(tag: string) {
  return /^h[1-6]$/.test(tag) ? "Heading" : elementNames[tag] ?? "Element";
}

export function readPreviewJump(value: unknown) {
  return typeof value === "string" && /^[A-Za-z][\w-]{0,80}$/.test(value) ? value : undefined;
}

function readPreviewCaret(value: unknown): PreviewCaret | undefined {
  if (!value || typeof value !== "object" || !("run" in value) || !("offset" in value)) return;
  const { run, offset } = value;
  if (typeof run !== "number" || typeof offset !== "number" || !Number.isSafeInteger(run) || !Number.isSafeInteger(offset)
    || run < 0 || run > maxSelectionText || offset < 0 || offset > maxSelectionText) return;
  return { run, offset };
}

function readPreviewStyle(value: unknown): PreviewStyle | undefined {
  if (!value || typeof value !== "object" || !("family" in value) || !("size" in value) || typeof value.family !== "string" || typeof value.size !== "string") return;
  const colours = "colours" in value && Array.isArray(value.colours)
    ? value.colours.slice(0, 6).flatMap((color) => typeof color === "string" ? styleHex(color) ?? [] : []) : [];
  return { family: value.family.slice(0, 160), size: value.size.slice(0, 20), colours, hasOverrides: "hasOverrides" in value && value.hasOverrides === true };
}

export function readPreviewSelection(value: unknown): PreviewSelection | undefined {
  if (!value || typeof value !== "object" || !("path" in value) || !("label" in value) || !("scroll" in value) || !("tag" in value)) return;
  const { path, label, scroll, tag } = value;
  if (typeof path !== "string" || !/^\d{1,5}(?:\.\d{1,5}){0,49}$/.test(path) || typeof label !== "string" || typeof scroll !== "number" || !Number.isFinite(scroll)
    || typeof tag !== "string" || !/^[a-z][a-z0-9-]{0,50}$/.test(tag)) return;
  const href = "href" in value && typeof value.href === "string" ? safePreviewLink(value.href) : undefined;
  return {
    path, tag, label: label.slice(0, 150), scroll: Math.max(0, scroll), editable: "editable" in value && value.editable === true,
    hasParent: "hasParent" in value && value.hasParent === true,
    allowsInside: "allowsInside" in value && value.allowsInside === true,
    booking: "booking" in value && (value.booking === "services" || value.booking === "times") ? value.booking : undefined,
    jump: "jump" in value ? readPreviewJump(value.jump) : undefined, href,
    style: "style" in value ? readPreviewStyle(value.style) : undefined,
    caret: "caret" in value ? readPreviewCaret(value.caret) : undefined,
  };
}
