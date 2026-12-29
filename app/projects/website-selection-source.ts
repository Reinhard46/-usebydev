import { isClip, mediaStyle, validateMediaChange } from "./website-media-data";
import { defaultTreeAdapter, html, parse, parseFragment, serialize, serializeOuter } from "parse5";
import type { DefaultTreeAdapterTypes } from "parse5";
import type { WebsiteFile } from "./website-code-data";
import type { PreviewColorChange } from "./website-preview-review";
import { actionLabelAttribute, blockContainers, canAddInside, fontFamilies, inlineContainers, inlineTags, maxRichTextLength, maxSelectionText, originalStyleAttribute, readPreviewJump, safePreviewLink, selectableTags, shadows, structuredContainers, styleHex, templateAddress, textTags } from "./website-selection";
import type { ElementStyleChange, SectionTemplateChange, SelectionChange } from "./website-selection";

type Element = DefaultTreeAdapterTypes.Element;
type Parent = DefaultTreeAdapterTypes.ParentNode;
type Child = DefaultTreeAdapterTypes.ChildNode;

const selectableElements = new Set(selectableTags.split(", ").filter((tag) => !tag.startsWith("[")));
const editableElements = new Set(textTags.split(", "));
const decorativeTags = new Set(["svg", "img"]);

export function childElements(parent: Parent) {
  return parent.childNodes.filter((node): node is Element => "tagName" in node);
}

export function documentBody(document: DefaultTreeAdapterTypes.Document) {
  const root = childElements(document).find((node) => node.tagName === "html");
  return root && childElements(root).find((node) => node.tagName === "body");
}

function isSelectable(element: Element) {
  return selectableElements.has(element.tagName) || element.attrs.some(({ name }) => name === "data-select-label");
}

function canEditText(element: Element): boolean {
  function inlineOnly(node: Element): boolean {
    return childElements(node).every((child) => decorativeTags.has(child.tagName) || (inlineTags.has(child.tagName) && inlineOnly(child)));
  }
  return editableElements.has(element.tagName) && inlineOnly(element);
}

export function markPreviewTargets(body: Element) {
  function mark(element: Element, path: string, withinSvg = false) {
    element.attrs = element.attrs.filter(({ name }) => name !== "data-usebydev-target" && name !== "data-usebydev-text" && name !== "data-usebydev-add-inside");
    if (!withinSvg && isSelectable(element)) {
      element.attrs.push({ name: "data-usebydev-target", value: path });
      if (canEditText(element)) element.attrs.push({ name: "data-usebydev-text", value: "" });
      if (acceptsBlock(element)) element.attrs.push({ name: "data-usebydev-add-inside", value: "" });
    }
    childElements(element).forEach((child, index) => mark(child, `${path}.${index}`, withinSvg || element.tagName === "svg"));
  }
  childElements(body).forEach((element, index) => mark(element, String(index)));
}

function readWebsiteDocument(files: WebsiteFile[]) {
  const entry = files.find((file) => file.path === "index.html");
  if (!entry || !("text" in entry)) throw new Error("The website’s index.html is unavailable.");
  const document = parse(entry.text);
  const body = documentBody(document);
  if (!body) throw new Error("The website page is unavailable.");
  return { entry, document, body };
}

function locateSelection(files: WebsiteFile[], path: string) {
  const { entry, document, body } = readWebsiteDocument(files);
  let element: Element | undefined = body;
  for (const part of path.split(".")) {
    element = element && childElements(element)[Number(part)];
  }
  if (!element?.parentNode || !isSelectable(element)) throw new Error("That element moved. Select it again to continue.");
  return { entry, document, element, parent: element.parentNode };
}

function acceptsBlock(element: Element) {
  return canAddInside(element.tagName, element.attrs.find(({ name }) => name === "class")?.value);
}

export function pageMedia(files: WebsiteFile[]) {
  const { body } = readWebsiteDocument(files);
  const items: { path: string; tag: string; src: string; mobileSrc?: string; alt: string; name: string }[] = [];
  function visit(parent: Parent, prefix: string) {
    childElements(parent).forEach((element, i) => {
      const path = prefix + i;
      const tag = element.tagName;
      if (tag !== "img" && tag !== "svg" && tag !== "video") return visit(element, path + ".");
      const alt = attribute(element, "alt") || attribute(element, "aria-label") || "";
      const src = attribute(element, "src") ?? "";
      const local = files.find(f => "asset" in f && f.path === src.replace(/^\.?\//,""));
      const source = "tagName" in parent && parent.tagName === "picture"
        ? childElements(parent).find(child => child.tagName === "source" && attribute(child, "media") === "(max-width: 640px)") : undefined;
      const mobileSrc = source && attribute(source, "srcset");
      items.push({path, tag, alt, mobileSrc,
        name: local?.path ?? (alt || ({svg:"Illustration",img:"Image",video:"Video"}[tag]) + " " + (items.length + 1)),
        src: tag === "svg" ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(serializeOuter(element).replace(/^<svg(?=[ >])(?![^>]* xmlns=)/,'<svg xmlns="http://www.w3.org/2000/svg"'))
          : local && "asset" in local ? local.asset : src });
    });
  }
  visit(body, "");
  return items;
}

export function copySelectionMarkup(files: WebsiteFile[], path: string) {
  return serializeOuter(locateSelection(files, path).element);
}

function setAttribute(element: Element, name: string, value: string) {
  const attribute = element.attrs.find((attr) => attr.name === name);
  if (attribute) attribute.value = value;
  else element.attrs.push({ name, value });
}

function insertAfter(anchor: Element, node: Element) {
  const parent = anchor.parentNode!;
  const next = parent.childNodes[parent.childNodes.indexOf(anchor) + 1];
  if (next) defaultTreeAdapter.insertBefore(parent, node, next);
  else defaultTreeAdapter.appendChild(parent, node);
}

function attribute(element: Element, name: string) {
  return element.attrs.find((item) => item.name === name)?.value;
}

function hasClass(element: Element, name: string) {
  return Boolean(attribute(element, "class")?.split(/\s+/).includes(name));
}

function isBookingSite(element: Element) {
  return hasClass(element, "project-demo-site") && attribute(element, "data-demo") === "booking";
}

function findAncestor(element: Element, matches: (node: Element) => boolean) {
  for (let node: Parent | null = element; node && "tagName" in node; node = node.parentNode) {
    if (matches(node)) return node;
  }
}

function makeElement(tag: string, attributes: Record<string, string> = {}, text?: string) {
  const element = defaultTreeAdapter.createElement(tag, html.NS.HTML, Object.entries(attributes).map(([name, value]) => ({ name, value })));
  if (text) defaultTreeAdapter.insertText(element, text);
  return element;
}

function addBookingOption(element: Element, change: Extract<SelectionChange, { kind: "add-service" | "add-time" }>) {
  const site = findAncestor(element, isBookingSite);
  const services = site && childElements(site).find((node) => attribute(node, "id") === "services");
  if (!site || (!services && !findAncestor(element, (node) => attribute(node, "data-website-jump") === "services"))) {
    throw new Error("Select the booking section first.");
  }
  const time = change.kind === "add-time";
  const label = time ? change.time.trim().padStart(5, "0") : change.name.trim();
  if (time && !/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(label)) throw new Error("Enter a time in hours and minutes, such as 16:15.");
  if (!time && (!label || label.length > 100 || change.description.length > 200 || change.duration.length > 40)) throw new Error("Enter a service name and shorten the description or duration.");

  const section = services ?? makeElement("section", { id: "services", class: "preview-site-content", tabindex: "-1" });
  if (!services) {
    defaultTreeAdapter.appendChild(section, makeElement("h2", { class: "preview-site-section-title" }, "Choose a service"));
    defaultTreeAdapter.appendChild(site, section);
  }
  let panel = childElements(section).find((node) => hasClass(node, "preview-booking-panel"));
  if (time && !panel) {
    panel = makeElement("fieldset", { class: "preview-booking-panel", hidden: "" });
    defaultTreeAdapter.appendChild(panel, makeElement("legend", {}, "Choose a time"));
    defaultTreeAdapter.appendChild(panel, makeElement("p", { class: "preview-site-selection", role: "status" }));
    defaultTreeAdapter.appendChild(section, panel);
  }
  const salon = attribute(site, "data-salon") === "true";
  const groupClass = time ? "preview-booking-times" : salon ? "preview-salon-services" : "preview-site-cards";
  const container = time && panel ? panel : section;
  let group = childElements(container).find((node) => hasClass(node, groupClass));
  if (!group) {
    group = makeElement("div", { class: groupClass });
    const before = time ? childElements(container).find((node) => hasClass(node, "preview-site-selection")) : panel;
    if (before) defaultTreeAdapter.insertBefore(container, group, before);
    else defaultTreeAdapter.appendChild(container, group);
  }

  const dataName = time ? "data-website-time" : "data-website-choice";
  if (childElements(group).some((option) => attribute(option, dataName)?.toLowerCase() === label.toLowerCase())) {
    throw new Error(time ? "That time slot already exists." : "A service with that name already exists.");
  }
  const button = makeElement("button", { type: "button", [dataName]: label, "aria-pressed": "false" });
  if (time) defaultTreeAdapter.insertText(button, label);
  else {
    const description = change.description.trim();
    const duration = change.duration.trim();
    if (salon || description || duration) {
      const copy = salon ? button : makeElement("span", { style: "display:grid;gap:.25rem" });
      defaultTreeAdapter.appendChild(copy, makeElement("strong", {}, label));
      if (description) defaultTreeAdapter.appendChild(copy, makeElement("span", {}, description));
      if (duration) defaultTreeAdapter.appendChild(copy, makeElement("small", {}, duration));
      if (!salon) defaultTreeAdapter.appendChild(button, copy);
    } else defaultTreeAdapter.insertText(button, label);
  }
  const anchor = findAncestor(element, (node) => node.parentNode === group && attribute(node, dataName) !== undefined);
  if (anchor) insertAfter(anchor, button);
  else defaultTreeAdapter.appendChild(group, button);
}

function addBlock(container: Element, change: Extract<SelectionChange, { kind: "add" }>, after?: Element) {
  const tag = container.tagName;
  let block = defaultTreeAdapter.createElement(inlineContainers.has(tag) ? "span" : change.tag, html.NS.HTML, []);
  defaultTreeAdapter.insertText(block, change.text);

  const wrap = (name: string) => {
    const wrapper = defaultTreeAdapter.createElement(name, html.NS.HTML, []);
    defaultTreeAdapter.appendChild(wrapper, block);
    block = wrapper;
  };
  if (["ul", "ol", "menu"].includes(tag)) wrap("li");
  if (["table", "thead", "tbody", "tfoot", "tr"].includes(tag)) {
    const parent = container.parentNode;
    const head = tag === "thead" || (tag === "tr" && parent && "tagName" in parent && parent.tagName === "thead");
    wrap(head ? "th" : "td");
    if (tag !== "tr") wrap("tr");
    if (tag === "table") wrap("tbody");
  }

  if (after && (tag !== "table" || after.tagName === "tbody")) insertAfter(after, block);
  else if (tag === "table") {
    const footer = childElements(container).find((child) => child.tagName === "tfoot");
    if (footer) defaultTreeAdapter.insertBefore(container, block, footer);
    else defaultTreeAdapter.appendChild(container, block);
  } else {
    const lastContent = container.childNodes.findLast((child) => "tagName" in child || ("value" in child && child.value.trim()));
    if ((tag === "button" || tag === "a") && lastContent && "tagName" in lastContent && lastContent.tagName === "svg") {
      defaultTreeAdapter.insertTextBefore(container, " ", lastContent);
      defaultTreeAdapter.insertBefore(container, block, lastContent);
    } else {
      if (inlineContainers.has(tag) && container.childNodes.length) defaultTreeAdapter.insertText(container, " ");
      defaultTreeAdapter.appendChild(container, block);
    }
  }
}

function addAtPageEnd(files: WebsiteFile[], change: Extract<SelectionChange, { kind: "add" }>) {
  const { entry, document, body } = readWebsiteDocument(files);
  const main = childElements(body).find((element) => element.tagName === "main");
  const demo = main && childElements(main).find((element) => element.attrs.some(({ name, value }) => name === "id" && value === "website-top"));
  addBlock(demo ?? main ?? body, change);
  return files.map((file) => file === entry ? { path: entry.path, text: serialize(document) } : file);
}

const sectionParents = new Set(["article", "aside", "body", "div", "main", "section"]);
const sectionGrid = "display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr));gap:1.25rem;align-items:start";

function insertTemplateSection(element: Element, change: SectionTemplateChange) {
  const anchor = findAncestor(element, (node) => node.tagName === "section" && Boolean(node.parentNode && "tagName" in node.parentNode && sectionParents.has(node.parentNode.tagName)))
    ?? findAncestor(element, (node) => Boolean(node.parentNode && "tagName" in node.parentNode && ["article", "main", "body"].includes(node.parentNode.tagName)));
  if (!anchor || !anchor.parentNode) throw new Error("Select a section on the page to choose where to insert the template.");
  const { content, heading } = change;
  if (!heading.trim()) throw new Error("Enter a heading for the section.");
  const ink = change.useTheme ? "var(--site-ink,inherit)" : "#172438";
  const paper = change.useTheme ? "var(--site-paper,transparent)" : "#f8fafc";
  const soft = change.useTheme ? "var(--site-soft,#94a3b84d)" : "#e2e8f0";
  const style = `padding:clamp(1.5rem,5vw,4rem);border-block-start:1px solid ${soft};background:${paper};color:${ink};overflow-wrap:anywhere;${change.useTheme ? "" : "font-family:system-ui,sans-serif"}`;
  const section = makeElement("section", { id: change.id, class: "website-template-section", style, "aria-label": heading });
  const copy = makeElement("div");
  defaultTreeAdapter.appendChild(copy, makeElement("h2", { style: `font-size:clamp(1.75rem,4vw,3rem);line-height:1.12;margin:0 0 .6em;${change.useTheme ? "font-family:var(--site-heading-font,inherit)" : ""}` }, heading));
  if (change.description) defaultTreeAdapter.appendChild(copy, makeElement("p", { style: "line-height:1.65;white-space:pre-line;max-width:62ch" }, change.description));
  defaultTreeAdapter.appendChild(section, copy);

  if (content.type === "intro" && content.image) {
    const image = templateAddress(content.image, "image");
    if (!image) throw new Error("Enter an HTTPS image address.");
    setAttribute(section, "style", `${style};${sectionGrid}`);
    defaultTreeAdapter.appendChild(section, makeElement("img", { src: image.href, alt: content.alt, referrerpolicy: "no-referrer", "data-website-template-image": "", style: "display:block;width:100%;height:auto;border-radius:.75rem" }));
  } else if (content.type === "publications") {
    if (!content.entries.length) throw new Error("Enter a title for at least one publication.");
    const grid = makeElement("div", { style: `${sectionGrid};margin-top:1.25rem;align-items:stretch` });
    for (const { title, href } of content.entries) {
      const url = href ? templateAddress(href, "link") : undefined;
      if (href && !url) throw new Error("Enter a valid website address for each linked publication.");
      const card = makeElement("article", { style: `padding:1rem;border:1px solid ${soft};border-radius:.75rem` });
      const name = makeElement("h3", { style: "font-size:1.1rem;margin:0" });
      if (url) defaultTreeAdapter.appendChild(name, makeElement("a", { href: url.href }, title));
      else defaultTreeAdapter.insertText(name, title);
      defaultTreeAdapter.appendChild(card, name);
      defaultTreeAdapter.appendChild(grid, card);
    }
    defaultTreeAdapter.appendChild(section, grid);
  } else if (content.type === "contact") {
    const address = templateAddress(content.href, "contact");
    if (!address) throw new Error("Enter a website or mailto: address for the contact link.");
    const accent = change.useTheme ? "var(--site-action,#214b7a)" : "#214b7a";
    defaultTreeAdapter.appendChild(section, makeElement("a", { href: address.href, style: `display:inline-block;margin-top:1rem;padding:.65rem 1rem;border-radius:.5rem;background:${accent};color:white;text-decoration:none` }, content.label));
  }

  if (change.position === "above") defaultTreeAdapter.insertBefore(anchor.parentNode, section, anchor);
  else insertAfter(anchor, section);
}

function replaceRichText(element: Element, markup: string, href?: string) {
  if (!canEditText(element)) throw new Error("Select a heading, paragraph, or another text element to edit.");
  if (markup.length > maxRichTextLength) throw new Error("That text is too long for a single visual edit.");
  const protectedNodes: Element[] = [];
  const originalValues = new Set<string>();
  let withinLinkOrButton = false;
  for (let node: Parent | null = element; node && "tagName" in node; node = node.parentNode) {
    if (node.tagName === "a" || node.tagName === "button") {
      withinLinkOrButton = true;
      break;
    }
  }
  function remember(node: Element) {
    if (decorativeTags.has(node.tagName)) {
      protectedNodes.push(node);
      return;
    }
    for (const { name, value } of node.attrs) originalValues.add(`${name}\n${value}`);
    childElements(node).forEach(remember);
  }
  childElements(element).forEach(remember);

  const fragment = parseFragment(element, markup, {});
  const formattingStyle = /^(?:font-weight:\s*(?:normal|bold|[1-9]00)|font-style:\s*(?:normal|italic)|text-decoration(?:-line)?:\s*(?:none|underline|line-through))$/i;
  function clean(children: Child[]): Child[] {
    return children.flatMap((child): Child[] => {
      if (child.nodeName === "#text") return [child];
      if (!("tagName" in child)) return [];
      if (decorativeTags.has(child.tagName)) {
        const marker = child.attrs.find(({ name }) => name === "data-usebydev-decoration");
        const original = marker && protectedNodes[Number(marker.value)];
        if (!original || original.tagName !== child.tagName) return [];
        return [original];
      }
      if (["script", "style", "iframe", "template", "object"].includes(child.tagName)) return [];
      child.childNodes = clean(child.childNodes);
      for (const node of child.childNodes) node.parentNode = child;
      if (!inlineTags.has(child.tagName) || (withinLinkOrButton && child.tagName === "a")) {
        return child.childNodes;
      }
      child.attrs = child.attrs.flatMap(({ name, value }) => {
        if (name === "href" && child.tagName === "a" && safePreviewLink(value)) return [{ name, value }];
        if (name === actionLabelAttribute && child.tagName === "span" && (element.tagName === "a" || element.tagName === "button")) {
          return [{ name, value: "" }];
        }
        if (["class", "id", "title", "style", "aria-label", "aria-hidden"].includes(name) && originalValues.has(`${name}\n${value}`)) {
          return [{ name, value }];
        }
        if (name === "style") {
          const formatting = value.split(";").map((style) => style.trim()).filter((style) => formattingStyle.test(style)).join("; ");
          if (formatting) return [{ name, value: formatting }];
        }
        return [];
      });
      return [child];
    });
  }

  const next = clean(fragment.childNodes);
  const textLength = (nodes: Child[]): number => nodes.reduce((total, node) =>
    total + ("value" in node ? node.value.length : "tagName" in node && !decorativeTags.has(node.tagName) ? textLength(node.childNodes) : 0), 0);
  if (textLength(next) > maxSelectionText) throw new Error("Use up to 4,000 characters for one text edit.");

  for (const child of [...element.childNodes]) defaultTreeAdapter.detachNode(child);
  for (const child of next) defaultTreeAdapter.appendChild(element, child);
  if (element.tagName === "a" && href !== undefined) {
    const address = safePreviewLink(href);
    if (!address) throw new Error("Enter a valid link address.");
    setAttribute(element, "href", address);
  }
  if (element.tagName === "button" && attribute(element, "data-website-jump") !== undefined && href !== undefined) {
    const id = href.startsWith("#") && readPreviewJump(href.slice(1));
    if (!id) throw new Error("Enter a page section such as #services.");
    setAttribute(element, "data-website-jump", id);
  }
}

function applyElementStyle(element: Element, style: CSSStyleDeclaration, change: ElementStyleChange) {
  const values = {
    "font-family": change.family && fontFamilies[change.family],
    "font-size": change.size !== undefined && Number.isFinite(change.size) && change.size >= 0 ? `${change.size}px` : undefined,
    "line-height": change.lineHeight !== undefined && Number.isFinite(change.lineHeight) && change.lineHeight >= 0 ? String(change.lineHeight) : undefined,
    "letter-spacing": change.spacing !== undefined && Number.isFinite(change.spacing) ? `${change.spacing}px` : undefined,
    "font-weight": change.weight !== undefined ? String(change.weight) : undefined,
    "text-align": change.align,
    color: change.color && styleHex(change.color),
    "background-color": change.background && styleHex(change.background),
  };
  let original: Record<string, unknown> = {};
  try {
    const stored = JSON.parse(attribute(element, originalStyleAttribute) ?? "{}");
    if (stored && typeof stored === "object" && !Array.isArray(stored)) original = stored;
  } catch {
    // Hand-edited markup may contain invalid style metadata.
  }

  for (const [property, value] of Object.entries(values)) {
    if (change.reset) {
      const baseline = original[property];
      if (!Array.isArray(baseline) || typeof baseline[0] !== "string") continue;
      const [initial, priority] = baseline;
      if (initial) style.setProperty(property, initial, priority === "important" ? "important" : "");
      else style.removeProperty(property);
    } else if (value) {
      const priority = style.getPropertyPriority(property);
      if (!Object.hasOwn(original, property)) original[property] = [style.getPropertyValue(property), priority];
      style.setProperty(property, value, priority);
    }
  }

  if (change.reset) element.attrs = element.attrs.filter(({ name }) => name !== originalStyleAttribute);
  else if (Object.keys(original).length) setAttribute(element, originalStyleAttribute, JSON.stringify(original));
}

export function applyPreviewColorChanges(files: WebsiteFile[], changes: PreviewColorChange[]) {
  const { entry, document, body } = readWebsiteDocument(files);
  const style = window.document.createElement("span").style;
  for (const change of changes) {
    const element = change.path === "body" ? body : change.path.split(".").reduce<Element | undefined>((parent, index) => (
      parent && childElements(parent)[Number(index)]
    ), body);
    if (!element || (element !== body && !isSelectable(element))) throw new Error("The preview changed while it was being checked. Try again.");
    style.cssText = attribute(element, "style") ?? "";
    applyElementStyle(element, style, { kind: "style", ...change });
    const paper = change.sitePaper && styleHex(change.sitePaper);
    if (paper) style.setProperty("--site-paper", paper);
    if (style.cssText) setAttribute(element, "style", style.cssText);
  }
  return files.map((file) => file === entry ? { ...entry, text: serialize(document) } : file);
}

export function applySelectionChange(files: WebsiteFile[], path: string | undefined, change: SelectionChange) {
  if (!path && change.kind === "add") return addAtPageEnd(files, change);
  if (path === "" && change.kind === "image") {
    const { entry, document, body } = readWebsiteDocument(files);
    const index = childElements(body).length;
    defaultTreeAdapter.appendChild(body, makeElement("img", {}));
    files = files.map(file => file === entry ? {path:entry.path, text:serialize(document)} : file);
    path = String(index);
  }
  if (!path) throw new Error("Choose a website element first.");
  const { entry, document, element, parent } = locateSelection(files, path);
  const removedBookingStatus = change.kind === "remove" && hasClass(element, "preview-site-selection") && Boolean(findAncestor(element, isBookingSite));

  switch (change.kind) {
    case "image": {
      if (!["img", "svg", "video"].includes(element.tagName)) throw new Error("Choose a photo, illustration or video.");
      validateMediaChange(change);
      const clip = isClip(change.src);
      const label = change.alt.trim().slice(0, 180);
      const media = clip
        ? makeElement("video", { src: change.src, "aria-label": label, controls: "", playsinline: "", preload: "metadata" })
        : makeElement("img", { src: change.src, alt: label });
      for (const attr of element.attrs) if (["class","id","width","height","loading","decoding"].includes(attr.name))
        media.attrs.push({ ...attr });
      setAttribute(media, "style", mediaStyle(attribute(element,"style") ?? "", change.fit));
      const inPicture = "tagName" in parent && parent.tagName === "picture";
      const anchor = inPicture ? parent : element;
      const container = anchor.parentNode;
      if (!container) throw new Error("Select this image again.");
      let replacement = media;
      if (change.mobileSrc || (inPicture && !clip)) {
        replacement = makeElement("picture", {});
        if (inPicture) replacement.attrs = parent.attrs.map(attr => ({...attr}));
        else setAttribute(replacement, "style", "display:contents");
        setAttribute(replacement, "data-ub-media", "");
        if (change.mobileSrc) defaultTreeAdapter.appendChild(replacement,
          makeElement("source", { media: "(max-width: 640px)", srcset: change.mobileSrc }));
        defaultTreeAdapter.appendChild(replacement, media);
      }
      defaultTreeAdapter.insertBefore(container, replacement, anchor);
      defaultTreeAdapter.detachNode(anchor);
      break;
    }
    case "add-section":
      insertTemplateSection(element, change);
      break;
    case "add-service":
    case "add-time":
      addBookingOption(element, change);
      break;
    case "remove":
      defaultTreeAdapter.detachNode(element);
      break;
    case "duplicate": {
      const duplicate = parseFragment("tagName" in parent ? parent : element, serializeOuter(element), {}).childNodes[0];
      if (!duplicate || !("tagName" in duplicate)) throw new Error("This element couldn’t be duplicated.");
      function clearIds(node: Element) {
        node.attrs = node.attrs.filter(({ name }) => name !== "id");
        childElements(node).forEach(clearIds);
      }
      clearIds(duplicate);
      insertAfter(element, duplicate);
      break;
    }
    case "rich-text":
      replaceRichText(element, change.markup, change.href);
      break;
    case "add": {
      if (change.inside && acceptsBlock(element)) {
        addBlock(element, change);
        break;
      }
      let anchor = element;
      while (anchor.parentNode && "tagName" in anchor.parentNode) {
        const parent = anchor.parentNode;
        if ((blockContainers.has(parent.tagName) || structuredContainers.has(parent.tagName)) && acceptsBlock(parent)) break;
        anchor = parent;
      }
      const container = anchor.parentNode;
      if (!container || !("tagName" in container)) throw new Error("This part of the page is unavailable. Select it again.");
      addBlock(container, change, anchor);
      break;
    }
    case "style":
    case "effect": {
      const style = window.document.createElement("span").style;
      style.cssText = element.attrs.find(({ name }) => name === "style")?.value ?? "";
      if (change.kind === "effect") style.boxShadow = shadows[change.shadow];
      else applyElementStyle(element, style, change);
      if (style.cssText) setAttribute(element, "style", style.cssText);
      else element.attrs = element.attrs.filter(({ name }) => name !== "style");
      break;
    }
  }

  return files.map((file) => {
    if (file === entry) return { path: entry.path, text: serialize(document) };
    if (!removedBookingStatus || file.path !== "site.js" || !("text" in file)) return file;
    // Keep the time buttons working in older generated copies after their status line is removed.
    const text = file.text.replace(
      'if (websiteTime && choice && status) {\n    selectButton(button, "[data-website-time]");\n    status.textContent =',
      'if (websiteTime && choice) {\n    selectButton(button, "[data-website-time]");\n    if (status) status.textContent =',
    );
    return text === file.text ? file : { ...file, text };
  });
}
