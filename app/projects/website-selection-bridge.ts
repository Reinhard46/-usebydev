import { actionLabelAttribute, bookingPanelSelector, bookingSectionSelector, bookingSiteSelector, clickToTypeTags, jumpTargetSelector, maxRichTextLength, maxSelectionText, originalStyleAttribute } from "./website-selection";
import { previewReviewTargets } from "./website-preview-review";

const labelStyles = { bold: ["fontWeight", "700"], italic: ["fontStyle", "italic"], underline: ["textDecorationLine", "underline"] };

export const selectionStyles = `
  [data-usebydev-selecting] [data-usebydev-target],
  [data-usebydev-selecting] [data-usebydev-target] * { cursor: default !important; }
  [data-usebydev-selecting] [data-usebydev-text],
  [data-usebydev-selecting] [data-usebydev-text] * { cursor: text !important; }
  [data-usebydev-selecting] svg[data-usebydev-target],
  [data-usebydev-selecting] svg[data-usebydev-target] * { cursor: default !important; }
  [data-usebydev-hover] { outline: 2px solid #2385ca !important; outline-offset: -2px; box-shadow: inset 0 0 0 100vmax #278cdb14; }
  [data-usebydev-picked] { outline: 2px solid #1c73ca !important; outline-offset: -2px; box-shadow: inset 0 0 0 100vmax #278cdb1c; }
  [data-usebydev-selection-label] {
    all: initial; position: fixed; z-index: 2147483647; pointer-events: none; user-select: none;
    box-sizing: border-box; max-width: min(220px, 85vw); padding: 4px 8px; border-radius: 5px;
    background: #155fc0; color: white; font: 500 12px/16px system-ui, sans-serif;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  [data-usebydev-selection-label][data-photo] {
    display:flex; pointer-events:auto; background:#25292f; color:white; padding:3px;
    border:1px solid #535966; border-radius:8px; box-shadow:0 2px 10px #0003;
  }
  [data-usebydev-selection-label][data-photo] > button[data-action] {
    all:initial; color:white; background:transparent; padding:6px 10px; cursor:pointer; border-radius:5px;
    font:500 13px/17px system-ui,sans-serif;
  }
  [data-usebydev-selection-label][data-photo] > button[data-action]:is(:hover,:focus-visible) { background:#365993 }
  [data-usebydev-selection-label][data-photo] > button[data-action] + button { border-left:1px solid #ffffff33 }
  [data-usebydev-selection-label][data-photo] > button svg { display:inline-block; vertical-align:-2px; width:14px; height:14px; margin-right:6px; fill:none; stroke:currentColor; stroke-width:1.7; pointer-events:none }
  [data-usebydev-media-drop] {outline:3px solid #2563eb!important;outline-offset:-3px}
  [data-usebydev-editing], [data-usebydev-editing] * { cursor: text !important; }
  [data-usebydev-action-label] { position: relative; display: inline-grid; min-inline-size: 1ch; max-inline-size: 100%; }
  [data-usebydev-action-label] > [aria-hidden] { visibility: hidden; white-space: pre; overflow: hidden; }
  [data-usebydev-action-label] > input {
    position: absolute; inset: 0; box-sizing: border-box; width: 100%; min-width: 0; margin: 0; padding: 0;
    background: transparent; border: 0; color: inherit; font: inherit; letter-spacing: inherit; text-decoration: inherit; outline: none;
  }
  [data-usebydev-editing][data-usebydev-picked] {
    outline-offset: 2px;
    box-shadow: inset 0 0 0 1px #2385ca, inset 0 0 0 100vmax #278cdb1c;
    caret-color: #155b9c;
  }
  [data-usebydev-editing]:empty { min-height: 1em; }
`;

export const layoutReport = `
  // Report counts only. No preview content or addresses leave the frame.
  const reportLayout = () => {
    const root = document.documentElement;
    if (!root.clientWidth) return;
    const images = Array.from(document.images);
    const links = Array.from(document.querySelectorAll('a[href]'));
    const brokenLinks = links.filter(link => {
      const href = link.getAttribute('href').trim();
      if (!href || href === '#') return true;
      if (!href.startsWith('#')) return false;
      try { return !document.getElementById(decodeURIComponent(href.slice(1))); }
      catch { return true; }
    }).length;
    const buttons = Array.from(document.querySelectorAll('button, [role="button"]'));
    const unnamed = buttons.filter(button => !button.textContent.trim() &&
      !button.getAttribute('aria-label')?.trim() && !button.getAttribute('title')?.trim() &&
      !button.querySelector('img[alt]:not([alt=""])') &&
      !document.getElementById(button.getAttribute('aria-labelledby'))?.textContent?.trim()).length;
    parent.postMessage({type:"usebydev-preview-report",
      images: images.filter(image => image.complete && !image.naturalWidth).length,
      pending: images.filter(image => !image.complete).length,
      links: brokenLinks, buttons: unnamed,
      overflow: Math.max(0, root.scrollWidth - root.clientWidth - 1),
    }, "*");
  };
`;

export const selectionScript = `<script>
  (() => {
    let enabled = false, canUndo = false, canRedo = false, acceptDrop = false, hovered, picked, edit, range;
    const revealedPanels = new Set();
    const labelStyles = ${JSON.stringify(labelStyles)};
    const send = (kind, value) => parent.postMessage({ type: "usebydev-selection", kind, value }, "*");
    const editorEvent = (value) => parent.postMessage({ type: "usebydev-text-editor", value }, "*");
    const target = (event) => {
      if (!(event.target instanceof Element)) return;
      const label = event.target.closest("[${actionLabelAttribute}]");
      return event.target.closest("svg[data-usebydev-target]") || label?.parentElement?.closest("a[data-usebydev-target], button[data-usebydev-target]") || event.target.closest("[data-usebydev-target]");
    };
    function* textRuns(element) {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.nodeValue?.trim() && !node.parentElement?.closest("svg")) yield node;
      }
    }
    const caretAtPoint = (element, event) => {
      const position = document.caretPositionFromPoint?.(event.clientX, event.clientY);
      const legacy = position ? undefined : document.caretRangeFromPoint?.(event.clientX, event.clientY);
      const node = position?.offsetNode ?? legacy?.startContainer;
      const offset = position?.offset ?? legacy?.startOffset;
      if (!node || offset === undefined || !element.contains(node)) return;
      let run = 0;
      for (const text of textRuns(element)) {
        if (text === node) return { run, offset };
        run++;
      }
    };
    const toHex = (color) => {
      const value = color.trim();
      if (/^#[a-f0-9]{3,8}$/i.test(value)) return value.toLowerCase();
      const rgb = /^rgb\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)\\s*\\)$/i.exec(value);
      if (rgb) return "#" + rgb.slice(1).map((channel) => Number(channel).toString(16).padStart(2, "0")).join("");
    };
    const describeStyle = (element) => {
      const style = getComputedStyle(element);
      const site = getComputedStyle(element.closest(".project-demo-site, main") || document.body);
      const colours = ["--site-ink", "--site-paper", "--site-action"].map((property) => site.getPropertyValue(property));
      colours.push(site.color, site.backgroundColor);
      return { family: style.fontFamily, size: style.fontSize, colours: [...new Set(colours.map(toHex).filter(Boolean))], hasOverrides: element.hasAttribute(${JSON.stringify(originalStyleAttribute)}) };
    };
    const describe = (element, includeStyle = true) => {
      if (!element) return null;
      const name = element.getAttribute("data-select-label") || element.getAttribute("alt") || element.getAttribute("aria-label");
      const text = (element.textContent || "").trim();
      const tag = element.tagName.toLowerCase();
      const jumpTarget = element.closest(${JSON.stringify(jumpTargetSelector)});
      return {
        path: element.getAttribute("data-usebydev-target"),
        label: ((name || "").trim() || text.replace(/\\s+/g, " ") || tag).slice(0, 150),
        scroll: scrollY, tag,
        hasParent: Boolean(element.parentElement?.closest("[data-usebydev-target]")),
        allowsInside: element.hasAttribute("data-usebydev-add-inside"),
        booking: element.closest(${JSON.stringify(bookingSiteSelector)})
          ? element.closest(${JSON.stringify(bookingPanelSelector)}) ? "times" : element.closest(${JSON.stringify(bookingSectionSelector)}) ? "services" : undefined
          : undefined,
        jump: jumpTarget?.getAttribute("data-website-jump") ?? jumpTarget?.getAttribute("href")?.slice(1),
        editable: element.hasAttribute("data-usebydev-text") && text.length <= ${maxSelectionText},
        style: includeStyle ? describeStyle(element) : undefined,
        href: tag === "a" ? element.getAttribute("href")
          : tag === "button" && element.hasAttribute("data-website-jump") ? "#" + element.getAttribute("data-website-jump") : undefined,
      };
    };
    const reviewSelectors = ${JSON.stringify(previewReviewTargets)};
    const solidBackground = (element) => {
      for (let node = element; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.backgroundImage !== "none" || style.opacity !== "1") return;
        if (style.backgroundColor !== "rgba(0, 0, 0, 0)") return toHex(style.backgroundColor);
      }
      return "#ffffff";
    };
    const inspectColors = (requestId, kind) => {
      if (typeof requestId !== "string" || !Object.hasOwn(reviewSelectors, kind)) return;
      const selected = document.querySelectorAll(reviewSelectors[kind]);
      const elements = kind === "background" ? [selected[0] || document.body] : Array.from(selected).slice(0, 500);
      const samples = [];
      for (const element of elements) {
        const path = element === document.body ? "body" : element.getAttribute("data-usebydev-target");
        if (path === null || element.closest("[hidden], [aria-hidden=true]")) continue;
        const style = getComputedStyle(element);
        if (style.display === "none" || style.visibility !== "visible") continue;
        if ((kind === "contrast" || kind === "text") && !Array.from(element.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.nodeValue.trim())) continue;
        samples.push({ path, label: describe(element, false).label, foreground: toHex(style.color), background: solidBackground(element) });
        if (samples.length >= 250) break;
      }
      parent.postMessage({ type: "usebydev-preview-colors", requestId, samples }, "*");
    };
    const hover = (element) => {
      if (hovered === element) return;
      hovered?.removeAttribute("data-usebydev-hover");
      hovered = element;
      hovered?.setAttribute("data-usebydev-hover", "");
      send("hover", describe(hovered, false));
    };
    const badge = document.createElement("span");
    badge.setAttribute("data-usebydev-selection-label", "");
    badge.setAttribute("aria-hidden", "true");
    const positionBadge = () => {
      if (!picked) return;
      const rect = picked.getBoundingClientRect();
      badge.style.display = !picked.isConnected || rect.bottom <= 0 || rect.top >= innerHeight ||
        rect.right <= 0 || rect.left >= innerWidth || picked.hasAttribute("data-usebydev-editing") ? "none" : "block";
      const photo = badge.hasAttribute("data-photo");
      badge.style.left = Math.max(0, Math.min(rect.left + (photo ? (rect.width - badge.offsetWidth) / 2 : 0), document.documentElement.clientWidth - badge.offsetWidth)) + "px";
      badge.style.top = Math.max(0, rect.top >= badge.offsetHeight + 5 ? rect.top - badge.offsetHeight - 4 : rect.top + 2) + "px";
    };
    const badgeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(positionBadge) : null;
    const pick = (element) => {
      picked?.removeAttribute("data-usebydev-picked");
      badgeObserver?.disconnect();
      picked = element;
      if (!picked) {
        badge.remove();
        removeEventListener("scroll", positionBadge, true);
        removeEventListener("resize", positionBadge);
        return;
      }
      picked.setAttribute("data-usebydev-picked", "");
      const photo = picked.matches("img,svg,video");
      badge.toggleAttribute("data-photo",photo);
      badge.setAttribute("aria-hidden",String(!photo));
      badge.textContent = photo ? "" : describe(picked, false).label;
      if (photo) {
        for (const name of picked.matches("video") ? ["Replace"] : ["Replace", "Crop"]) {
          const action = document.createElement("button");
          action.type = "button";
          action.dataset.action = name.toLowerCase();
          const icon = document.createElementNS("http://www.w3.org/2000/svg","svg");
          icon.setAttribute("viewBox","0 0 20 20");
          icon.setAttribute("aria-hidden","true");
          const path = document.createElementNS(icon.namespaceURI,"path");
          path.setAttribute("d", name === "Crop" ? "M5 1V15H19M1 5H15V19" : "M2 2H18V18H2ZM2 15L7 10L10 13L14 9L18 13M7 6H8V7H7Z");
          icon.append(path);
          action.append(icon,name);
          badge.append(action);
        }
      }
      document.body.append(badge);
      positionBadge();
      badgeObserver?.observe(picked);
      addEventListener("scroll", positionBadge, true);
      addEventListener("resize", positionBadge);
    };
    let trial, revision = 0, dropTarget;
    function clearTrial() {
      if (!trial) return;
      const { original, temp, media, insertionScroll } = trial;
      trial = undefined;
      if (insertionScroll !== undefined) {temp.remove();scrollTo(0,insertionScroll);pick(undefined);return;}
      temp.replaceWith(original);
      if (picked === media) pick(enabled ? original.querySelector("img") || original : undefined);
    }
    async function tryMedia(path, change) {
      const order = ++revision;
      if (!enabled || !change || (path !== "" && !/^[0-9.]+$/.test(path))) return clearTrial();
      const inserted = path === "" ? document.createElement("img") : undefined;
      const current = trial?.originalElement || inserted || document.querySelector('[data-usebydev-target="' + path + '"]');
      if (!current?.matches("img,svg,video")) return;
      const original = current.parentElement?.matches("picture") ? current.parentElement : current;
      const clip = change.src.startsWith("data:video/");
      const media = document.createElement(clip ? "video" : "img");
      for (const attr of ["class","id","width","height","data-usebydev-target"]) {
        if (current.hasAttribute(attr)) media.setAttribute(attr,current.getAttribute(attr));
      }
      media.style.cssText = "max-width:100%;height:auto;" + (current.getAttribute("style") || "");
      if (change.fit) media.style.objectFit = change.fit;
      if (clip) {
        media.controls = true;
        media.preload = "metadata";
        media.src = change.src;
        media.setAttribute("aria-label", change.alt);
      } else {
        media.alt = change.alt;
        media.src = change.mobileSrc && matchMedia("(max-width:640px)").matches ? change.mobileSrc : change.src;
        try { await media.decode(); } catch { return; }
      }
      if (revision !== order || !enabled) return;
      const insertionScroll = inserted ? trial?.insertionScroll ?? scrollY : undefined;
      const firstInsertion = inserted && !trial;
      const previous = trial?.temp || original;
      if (firstInsertion) document.body.append(previous);
      if (!previous.isConnected) return;
      let temp = media;
      if (!clip && (change.mobileSrc || original.localName === "picture")) {
        temp = original.localName === "picture" ? original.cloneNode(false) : document.createElement("picture");
        if (original === current) temp.style.display = "contents";
        if (change.mobileSrc) {
          const source = document.createElement("source");
          source.media = "(max-width:640px)";
          source.srcset = change.mobileSrc;
          temp.append(source);
        }
        media.src = change.src;
        temp.append(media);
      }
      previous.replaceWith(temp);
      trial = { original, originalElement:current, temp, media, insertionScroll };
      if (!inserted) pick(media);
      if (firstInsertion) media.scrollIntoView({block:"nearest",behavior:"instant"});
    }
    const mark = (path) => {
      pick(typeof path === "string" && /^[0-9.]+$/.test(path) ? document.querySelector('[data-usebydev-target="' + path + '"]') : undefined);
      hover(undefined);
    };
    const setSelectionMode = (active) => {
      enabled = active;
      document.documentElement.toggleAttribute("data-usebydev-selecting", active);
      if (active) {
        for (const panel of document.querySelectorAll(${JSON.stringify(`${bookingSiteSelector} ${bookingPanelSelector}[hidden]`)})) {
          revealedPanels.add(panel);
          panel.hidden = false;
        }
      } else {
        for (const panel of revealedPanels) panel.hidden = true;
        revealedPanels.clear();
      }
    };
    const restore = () => {
      if (!edit) return;
      const { element, field, markup, link, linkAttribute, attributes } = edit;
      if (element.innerHTML !== markup) element.innerHTML = markup;
      if (link === null) element.removeAttribute(linkAttribute);
      else element.setAttribute(linkAttribute, link);
      if (field === element) for (const [name, value] of attributes) {
        if (value === null) field.removeAttribute(name);
        else field.setAttribute(name, value);
      }
      element.removeAttribute("data-usebydev-editing");
      edit = undefined;
      range = undefined;
      positionBadge();
    };
    const startEditing = (path, caret) => {
      if (edit && edit.element.getAttribute("data-usebydev-target") === path) {
        editorEvent({ kind: "ready" });
        return;
      }
      restore();
      if (typeof path !== "string" || !/^[0-9.]+$/.test(path)) return;
      const element = document.querySelector('[data-usebydev-target="' + path + '"][data-usebydev-text]');
      if (!(element instanceof HTMLElement)) {
        editorEvent({ kind: "error", message: "This text is unavailable. Select it again to edit." });
        return;
      }
      const markup = element.innerHTML;
      const runs = [...textRuns(element)];
      const savedLabel = element.querySelector(":scope > span[${actionLabelAttribute}]");
      let field = element;
      let label;
      // Keep a flex button's text together while the user edits around its icon.
      if (element.matches("a, button") && (runs.length === 0 || (runs.length === 1 && (runs[0].parentElement === element || runs[0].parentElement === savedLabel)))) {
        label = document.createElement("span");
        label.setAttribute("data-usebydev-action-label", "");
        const mirror = document.createElement("span");
        mirror.setAttribute("aria-hidden", "true");
        field = document.createElement("input");
        field.type = "text";
        field.maxLength = ${maxSelectionText};
        field.value = runs[0]?.nodeValue.trimEnd() || "";
        mirror.textContent = field.value || " ";
        field.addEventListener("input", () => { mirror.textContent = field.value || " "; });
        label.append(mirror, field);
        if (savedLabel) {
          for (const [property, value] of Object.values(labelStyles)) {
            if (savedLabel.style[property] === value) label.style[property] = value;
          }
          savedLabel.replaceWith(label);
        } else if (runs[0]) runs[0].replaceWith(label);
        else element.prepend(label);
      }
      const attributes = ["contenteditable", "role", "aria-label", "aria-multiline", "tabindex"].map(name => [name, element.getAttribute(name)]);
      const linkAttribute = element.matches("button[data-website-jump]") ? "data-website-jump" : "href";
      edit = { element, field, label, attributes, markup, linkAttribute, link: element.getAttribute(linkAttribute),
        initialValue: field.value, initialStyle: label?.style.cssText };
      pick(element);
      hover(undefined);
      element.setAttribute("data-usebydev-editing", "");
      field.setAttribute("aria-label", "Edit selected website text");
      if (!label) {
        field.setAttribute("contenteditable", "true");
        field.setAttribute("role", "textbox");
        field.setAttribute("aria-multiline", "true");
      }
      [...element.querySelectorAll("svg, img")].filter((node) => !node.parentElement.closest("svg, img")).forEach((node, index) => {
        node.setAttribute("data-usebydev-decoration", String(index));
        node.setAttribute("contenteditable", "false");
      });
      edit.start = element.innerHTML;
      field.focus({ preventScroll: true });
      if (label) {
        const offset = Math.min(caret?.offset ?? field.value.length, field.value.length);
        field.setSelectionRange(offset, offset);
        editorEvent({ kind: "ready" });
        return;
      }
      range = document.createRange();
      const editableRuns = [...textRuns(field)];
      const textNode = editableRuns[caret?.run] ?? editableRuns.at(-1);
      if (textNode) {
        range.setStart(textNode, Math.min(caret?.offset ?? textNode.length, textNode.length));
        range.collapse(true);
      } else {
        range.selectNodeContents(field);
        range.collapse(false);
      }
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      editorEvent({ kind: "ready" });
    };
    const focusRange = () => {
      edit.field.focus({ preventScroll: true });
      if (edit.label) return null;
      const selection = getSelection();
      if (range && edit.field.contains(range.commonAncestorContainer)) {
        selection.removeAllRanges();
        selection.addRange(range);
      }
      return selection;
    };
    const applyCommand = (command, next) => {
      if (command?.kind === "select-parent") {
        const container = picked?.parentElement?.closest("[data-usebydev-target]");
        if (!container) return;
        const item = describe(container);
        if (edit) applyCommand({ kind: "done" }, { item, edit: false });
        else {
          pick(container);
          send("pick", item);
        }
        return;
      }
      if (!edit) return;
      if (command?.kind === "done") {
        let markup = edit.element.innerHTML;
        let changed = markup !== edit.start;
        if (edit.label) {
          const copy = edit.element.cloneNode(true);
          const label = copy.children[Array.from(edit.element.children).indexOf(edit.label)];
          if (edit.label.style.cssText) {
            label.removeAttribute("data-usebydev-action-label");
            label.setAttribute("${actionLabelAttribute}", "");
            label.textContent = edit.field.value;
          } else label.replaceWith(document.createTextNode(edit.field.value));
          markup = copy.innerHTML;
          changed = edit.field.value !== edit.initialValue || edit.label.style.cssText !== edit.initialStyle;
        }
        const link = edit.element.getAttribute(edit.linkAttribute);
        const text = edit.label ? edit.field.value : edit.element.textContent || "";
        if (markup.length > ${maxRichTextLength} || text.length > ${maxSelectionText}) {
          editorEvent({ kind: "error", message: "Use up to 4,000 characters for one text edit." });
          return;
        }
        const href = link !== edit.link ? (edit.linkAttribute === "data-website-jump" ? "#" + link : link) : undefined;
        editorEvent({ kind: "done", markup, href, label: text.trim().replace(/\\s+/g, " ").slice(0, 150),
          changed: changed || link !== edit.link, next, jump: command.jump });
        return;
      }
      const selection = focusRange();
      if (command?.kind === "format" && Object.hasOwn(labelStyles, command.command)) {
        if (edit.label) {
          const [property, value] = labelStyles[command.command];
          edit.label.style[property] = edit.label.style[property] === value ? "" : value;
        } else if (!document.execCommand(command.command)) {
          editorEvent({ kind: "error", message: "Select some text in the preview and try the formatting control again." });
        }
      }
      if (command?.kind === "link" && typeof command.href === "string") {
        const anchorNode = selection?.anchorNode;
        const anchor = (anchorNode instanceof Element ? anchorNode : anchorNode?.parentElement)?.closest("a");
        if (edit.linkAttribute === "data-website-jump") {
          const section = command.href.startsWith("#") && document.getElementById(command.href.slice(1));
          if (section) edit.element.setAttribute(edit.linkAttribute, section.id);
          else editorEvent({ kind: "error", message: "Enter a section that exists on this page." });
        }
        else if (edit.element.tagName === "A") edit.element.setAttribute("href", command.href);
        else if (anchor && edit.element.contains(anchor)) anchor.setAttribute("href", command.href);
        else if (selection && !selection.isCollapsed) document.execCommand("createLink", false, command.href);
        else editorEvent({ kind: "error", message: "Select the words you want to link in the preview." });
      }
    };
  ${layoutReport}
  let positionScheduled = false;
  addEventListener("scroll", () => {
    if (positionScheduled) return;
    positionScheduled = true;
    requestAnimationFrame(() => {
      positionScheduled = false;
      parent.postMessage({type: "usebydev-preview-position", top: scrollY}, "*");
    });
  }, {passive:true});
  let scheduled = 0;
  const scheduleReport = () => {
    // The chat can cover a measurable preview. Browsers pause animation
    // frames there, so coalesce events without waiting for a visible paint.
    if (scheduled) return;
    scheduled = setTimeout(() => { scheduled = 0; reportLayout(); }, 16);
  };
  addEventListener("resize", scheduleReport);
  document.addEventListener("load", scheduleReport, true);
  document.addEventListener("error", scheduleReport, true);
  document.fonts?.ready.then(scheduleReport);
    addEventListener("message", (event) => {
      if (event.source !== parent) return;
    if (event.data?.type === "usebydev-request-report") { scheduleReport(); return; }
      if (event.data?.type === "usebydev-inspect-colors") inspectColors(event.data.requestId, event.data.target);
      if (event.data?.type === "usebydev-prepare-preview") {
        const { top, id, selecting, path } = event.data;
        setSelectionMode(selecting === true);
        if (enabled) mark(path);
        if (Number.isFinite(top)) scrollTo({ top, behavior: "instant" });
        else if (id) document.getElementById(id)?.scrollIntoView({ behavior: "instant" });
        else scrollTo({ top: 0, behavior: "instant" });
        parent.postMessage({ type: "usebydev-preview-ready" }, "*");
      scheduleReport();
      }
      if (event.data?.type === "usebydev-select-mode") {
        setSelectionMode(event.data.enabled === true);
        canUndo = event.data.canUndo === true;
        canRedo = event.data.canRedo === true;
        acceptDrop = event.data.drop === true;
        if (!enabled) { restore(); pick(undefined); hover(undefined); }
      }
      if (event.data?.type === "usebydev-mark-selection") {
        if (trial && trial.media.getAttribute("data-usebydev-target") !== event.data.path) { revision++; clearTrial(); }
        mark(event.data.path);
      }
      if (event.data?.type === "usebydev-media-preview") tryMedia(event.data.path, event.data.change);
      if (event.data?.type === "usebydev-scroll" && Number.isFinite(event.data.top)) scrollTo(0, event.data.top);
      if (event.data?.type === "usebydev-edit-start" && enabled) startEditing(event.data.path, event.data.caret);
      if (event.data?.type === "usebydev-edit-close") restore();
      if (event.data?.type === "usebydev-edit-command" && enabled) applyCommand(event.data.command);
    });
    document.addEventListener("selectionchange", () => {
      const selection = getSelection();
      if (edit && selection?.rangeCount && edit.field.contains(selection.anchorNode) && edit.field.contains(selection.focusNode)) range = selection.getRangeAt(0).cloneRange();
    });
    document.addEventListener("pointerover", (event) => {
      if (!enabled || event.pointerType === "touch") return;
      const element = target(event);
      hover(element && !edit?.element.contains(element) ? element : undefined);
    }, true);
    document.addEventListener("pointerout", (event) => { if (enabled && !event.relatedTarget) hover(undefined); }, true);
    document.addEventListener("pointerdown", (event) => {
      if (enabled && !edit?.element.contains(event.target) && target(event)?.matches?.("select, input, textarea")) event.preventDefault();
    }, true);
    document.addEventListener("click", (event) => {
      if (!enabled) return;
      if (badge.contains(event.target) && picked) {
        event.preventDefault();
        event.stopImmediatePropagation();
        const action = event.target.dataset.action;
        if (action) send(action, describe(picked));
        return;
      }
      if (trial) {event.preventDefault();event.stopImmediatePropagation();return;}
      if (edit && edit.element.contains(event.target)) {
        if (edit.label && edit.field === event.target) {
          event.preventDefault();
          event.stopImmediatePropagation();
          return;
        }
        if (edit.element.matches("a, button") || event.target.closest?.("a")) event.preventDefault();
        if (edit.field !== edit.element && !edit.field.contains(event.target)) focusRange();
        event.stopImmediatePropagation();
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      const element = target(event);
      if (!element) return;
      const item = describe(element);
      const typeHere = item.editable && element.matches(${JSON.stringify(clickToTypeTags)});
      if (typeHere) item.caret = caretAtPoint(element, event);
      if (edit) applyCommand({ kind: "done" }, { item, edit: typeHere });
      else {
        pick(element);
        send(typeHere ? "edit" : "pick", item);
      }
    }, true);
    document.addEventListener("dblclick", (event) => {
      if (!enabled || edit || trial) return;
      const element = target(event);
      if (element?.hasAttribute("data-usebydev-text")) send("edit", { ...describe(element), caret: caretAtPoint(element, event) });
    }, true);
    document.addEventListener("paste", (event) => {
      if (!edit || edit.label || !edit.field.contains(event.target)) return;
      event.preventDefault();
      document.execCommand("insertText", false, event.clipboardData?.getData("text/plain").slice(0, ${maxSelectionText}) || "");
    }, true);
    function clearDrop() {
      dropTarget?.removeAttribute("data-usebydev-media-drop");
      dropTarget = undefined;
    }
    document.addEventListener("dragleave", event => {
      if (!dropTarget?.contains(event.relatedTarget)) clearDrop();
    }, true);
    for (const name of ["dragover", "drop"]) document.addEventListener(name, event => {
      if (edit && edit.field.contains(event.target)) event.preventDefault();
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const element = target(event);
      if (!acceptDrop || edit || !element?.matches("img,svg,video")) {
        clearDrop();
        event.dataTransfer.dropEffect = "none";
        return;
      }
      if (name === "dragover") {
        event.dataTransfer.dropEffect = "copy";
        if (dropTarget !== element) {
          clearDrop(); dropTarget = element; element.setAttribute("data-usebydev-media-drop","");
        }
      } else {
        clearDrop();
        const files = event.dataTransfer.files;
        parent.postMessage({type:"usebydev-media-drop", value:describe(element), file:files.length === 1 ? files[0] : null}, "*");
      }
    },true);
    document.addEventListener("keydown", (event) => {
      if (!enabled || event.isComposing) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (edit) editorEvent({ kind: "cancel" });
        else send("exit");
      } else if ((event.shiftKey ? canRedo : canUndo) && !edit && (event.metaKey || event.ctrlKey) && !event.altKey
        && event.key.toLowerCase() === "z" && !event.target.closest?.("input, textarea, select, [contenteditable]")) {
        event.preventDefault();
        event.stopImmediatePropagation();
        send(event.shiftKey ? "redo" : "undo");
      } else if (edit && edit.field.contains(event.target) && event.key === "Enter") {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.metaKey || event.ctrlKey || edit.field !== edit.element) applyCommand({ kind: "done" });
        else document.execCommand("insertLineBreak");
      }
    }, true);
  })();
</script>`;
