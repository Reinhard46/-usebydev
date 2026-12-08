import { styleHex } from "./website-selection";

export const previewReviewTargets = {
  buttons: 'button, [role="button"], input[type="submit"], input[type="button"]',
  links: 'a[href]:not([role="button"])',
  headings: 'h1, h2, h3, h4, h5, h6',
  text: 'p, span, li, small, strong, em, label, blockquote, figcaption',
  background: '.project-demo-site',
  contrast: 'h1, h2, h3, h4, h5, h6, p, span, li, small, strong, em, label, blockquote, figcaption, button, a[href]',
} as const;

type Target = keyof typeof previewReviewTargets;
type ColorRequest = { target: Target; color?: string; label?: string; booking?: boolean; foreground?: boolean; singular?: boolean };
type PreviewSample = { path: string; label: string; foreground?: string; background?: string };
export type PreviewColorChange = { path: string; color?: string; background?: string; sitePaper?: string };

const colorWord = /\b(?:colou?rs?|contrast|background|palette|readab\w*|read|text)\b/i;
const changeWord = /\b(?:change|make|set|update|use|turn|recolou?r|adjust|switch|replace|darken|lighten)\b/i;
const contrastProblem = /\b(?:contrast|hard to read|difficult to read|can['’]t read|unreadable|too faint)\b/i;
const clarifyColor = 'Which part and what color? For example, “Make the booking buttons dark blue” or “Improve text contrast.”';

function requestedColor(question: string) {
  const hex = question.match(/#[a-f\d]{3,8}\b/gi);
  if (hex) {
    const [value] = hex;
    if (hex.length !== 1) return;
    if (value.length === 4) return `#${[...value.slice(1)].map((character) => character.repeat(2)).join("").toLowerCase()}`;
    return hexColor(value);
  }
  const words = question.toLowerCase().split(/\bfor (?:the )?(?:booking )?(?:buttons?|links?|headings?|text|background)\b/)[0]
    .trim().replace(/[.!?]+$/, "").replace(/ (?:please|as well|too)$/, "").split(/\s+/);
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return;
  for (const count of [3, 2, 1]) {
    const name = words.slice(-count).join("");
    if (!/^[a-z]{3,24}$/.test(name) || /^(?:transparent|inherit|initial|unset|revert|currentcolor)$/.test(name) || !CSS.supports("color", name)) continue;
    context.fillStyle = name;
    return styleHex(context.fillStyle);
  }
}

export function reviewColorRequest(question: string): ColorRequest | string {
  const explicitChange = changeWord.test(question);
  const label = question.match(/[“"]([^”"]{1,100})[”"]/)?.[1].trim();
  if (/\b(?:don['’]t|do not|without)\s+(?:change|make|set|update|adjust)\b/i.test(question)) return clarifyColor;
  const color = explicitChange || /\bfor (?:the )?/i.test(question) ? requestedColor(question) : undefined;
  if (!color && contrastProblem.test(question)) return { target: "contrast", label };
  if (!explicitChange && !color) return colorWord.test(question) ? clarifyColor : "Describe the issue you see in the preview. I can check text contrast or change a specific button, link, heading, text, or background color.";
  if (!color || /\b(?:and|or)\b/i.test(question.replace(/[“"][^”"]+[”"]/g, ""))) return clarifyColor;
  const scopedPart = /\b(?:header|footer|hero|navigation|banner|sidebar|selected|primary|secondary)\b|\b(?:in|on) (?:the )?(?!home(?:page| page)\b)\w+ (?:section|page)\b/i.test(question);
  if (scopedPart && !label) return "Which element should change? Put its exact button, link, or heading label in quotes.";
  const target = /\b(?:buttons?|cta)\b/i.test(question) ? "buttons"
    : /\blinks?\b/i.test(question) ? "links"
    : /\b(?:headings?|titles?)\b/i.test(question) ? "headings"
    : /\bbackground\b/i.test(question) ? "background"
    : /\b(?:text|paragraphs?)\b/i.test(question) ? "text" : undefined;
  if (!target) return clarifyColor;
  const booking = target === "buttons" && !label && /\b(?:booking|book) buttons?\b/i.test(question);
  const singular = !label && !booking && /\b(?:button|link|heading|title)\b/i.test(question) && !/\b(?:buttons|links|headings|titles)\b/i.test(question);
  return { target, color, label, booking, singular, foreground: target === "buttons" && /\b(?:text|labels?)\b/i.test(question) };
}

export function inspectPreviewColors(frame: HTMLIFrameElement, target: Target, signal: AbortSignal) {
  const requestId = crypto.randomUUID();
  const preview = frame.contentWindow;
  return new Promise<PreviewSample[]>((resolve, reject) => {
    const cleanup = () => {
      window.clearTimeout(timer);
      window.removeEventListener("message", receive);
      signal.removeEventListener("abort", abort);
    };
    const abort = () => { cleanup(); reject(signal.reason); };
    const receive = (event: MessageEvent) => {
      const data = event.data;
      if (event.source !== preview || data?.type !== "usebydev-preview-colors" || data.requestId !== requestId || !Array.isArray(data.samples)) return;
      const seen = new Set<string>();
      const samples = data.samples.slice(0, 250).flatMap((sample): PreviewSample[] => {
        if (!sample || typeof sample.path !== "string" || !/^(?:body|\d{1,5}(?:\.\d{1,5}){0,30})$/.test(sample.path)
          || typeof sample.label !== "string" || seen.has(sample.path)) return [];
        seen.add(sample.path);
        return [{ path: sample.path, label: sample.label.slice(0, 150), foreground: hexColor(sample.foreground), background: hexColor(sample.background) }];
      });
      cleanup();
      resolve(samples);
    };
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("The preview didn’t respond. Refresh it and try again."));
    }, 3500);
    if (signal.aborted) { abort(); return; }
    window.addEventListener("message", receive);
    signal.addEventListener("abort", abort, { once: true });
    preview?.postMessage({ type: "usebydev-inspect-colors", requestId, target }, "*");
  });
}

function hexColor(value: unknown) {
  return typeof value === "string" && /^#[a-f\d]{6}$/i.test(value) ? value.toLowerCase() : undefined;
}

function luminance(color: string) {
  const channels = [1, 3, 5].map((offset) => Number.parseInt(color.slice(offset, offset + 2), 16) / 255)
    .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(first: string, second: string) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function readableText(background: string) {
  return contrast("#ffffff", background) > contrast("#000000", background) ? "#ffffff" : "#000000";
}

export function planPreviewColorChange(request: ColorRequest, samples: PreviewSample[]): { changes: PreviewColorChange[]; reply: string } {
  const matching = samples.filter(({ label }) => request.label ? label.toLowerCase() === request.label.toLowerCase() : !request.booking || /\bbook\w*\b/i.test(label));
  if (!matching.length) return { changes: [], reply: "I couldn’t find that part in the website preview. Check the button or heading label and try again." };
  if (request.singular && matching.length > 1) return { changes: [], reply: "I found more than one match. Put the exact label in quotes so I can change the right one." };

  const color = request.color;
  if (request.target === "contrast") {
    const measured = matching.filter(({ foreground, background }) => foreground && background);
    const changes = measured.flatMap(({ path, foreground, background }) => contrast(foreground!, background!) < 4.5
      ? [{ path, color: readableText(background!) }] : []);
    const reply = changes.length ? `Improved text contrast on ${changes.length} ${changes.length === 1 ? "element" : "elements"}.`
      : measured.length ? `I checked ${measured.length} text elements against solid backgrounds. None needed a contrast change.`
      : "I couldn’t measure text against a solid background in this preview. Tell me which text and what color you’d like to use.";
    return { changes, reply };
  }
  if (!color) return { changes: [], reply: clarifyColor };
  const changes = matching.map(({ path, foreground, background }): PreviewColorChange => {
    if (request.target === "background" && path !== "body") return { path, sitePaper: color };
    if ((request.target === "buttons" && !request.foreground) || request.target === "background") {
      const solidColor = hexColor(color);
      return { path, background: color === background ? undefined : color, color: solidColor && (!foreground || contrast(solidColor, foreground) < 4.5) ? readableText(solidColor) : undefined };
    }
    return { path, color: color === foreground ? undefined : color };
  }).filter(({ color, background, sitePaper }) => color || background || sitePaper);
  const target = request.label ? `“${request.label}”` : request.booking ? "the booking buttons" : `the ${request.target}`;
  return { changes, reply: changes.length ? `Changed ${target} to ${color}.` : `${target[0].toUpperCase()}${target.slice(1)} already use ${color}.` };
}
