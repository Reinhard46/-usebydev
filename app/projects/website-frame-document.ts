import { parse, parseFragment, serialize } from "parse5";
import type { DefaultTreeAdapterTypes } from "parse5";
import type { WebsiteFile } from "./website-code-data";
import { layoutReport, selectionScript, selectionStyles } from "./website-selection-bridge";
import { documentBody, markPreviewTargets } from "./website-selection-source";
import { templateAddress } from "./website-selection";

type Element = DefaultTreeAdapterTypes.Element;

const bundleOrigin = "https://website.invalid";

const navigationScript = `<script>
  function goToSection(id) {
    if (id) document.getElementById(id)?.scrollIntoView();
    else scrollTo(0, 0);
  }
  addEventListener("message", (event) => {
    if (event.source !== parent || event.data?.type !== "usebydev-section" || typeof event.data.id !== "string") return;
    goToSection(event.data.id);
  });
  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element) || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const jump = event.target.closest("[data-website-jump]")?.getAttribute("data-website-jump");
    if (jump && document.getElementById(jump)) {
      parent.postMessage({ type: "usebydev-preview-navigation", id: jump }, "*");
      return;
    }
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    event.preventDefault();
    const fragment = link.getAttribute("href").slice(1);
    let id = fragment;
    try { id = decodeURIComponent(fragment); }
    catch {}
    goToSection(id);
    if (!id || document.getElementById(id)) parent.postMessage({ type: "usebydev-preview-navigation", id }, "*");
  });
</script>`;

function resolvePath(source: string, reference: string) {
  try {
    const url = new URL(reference, bundleOrigin + "/" + source);
    if (url.origin === bundleOrigin) return decodeURIComponent(url.pathname.slice(1));
  } catch {
    // Leave invalid references for the browser to handle.
  }
}

function dataUrl(mime: string, content: string) {
  // Blob URLs inherit an origin. Data URLs can load in an opaque sandbox.
  return `data:${mime};charset=utf-8,${encodeURIComponent(content.toWellFormed())}`;
}

function replaceCssAssets(css: string, source: string, assets: Map<string, string>) {
  return css.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]*))\s*\)/gi, (match, double, single, bare) => {
    const path = resolvePath(source, double ?? single ?? bare);
    const asset = path && assets.get(path);
    return asset ? `url("${asset}")` : match;
  });
}

function hasCoverContent(node: DefaultTreeAdapterTypes.ParentNode): boolean {
  return node.childNodes.some(child => {
    if ("value" in child) return Boolean(child.value.trim());
    if (!("tagName" in child) || child.tagName === "style" || child.attrs.some(attr => attr.name === "hidden")) return false;
    return child.tagName === "img" || child.tagName === "svg" || hasCoverContent(child);
  });
}

export function websiteFrameDocument(files: WebsiteFile[], assets: Map<string, string>, { selectable, preventOverscroll, thumbnail, probe }: {
  selectable: boolean;
  preventOverscroll?: boolean;
  thumbnail?: boolean;
  probe?: boolean;
}) {
  const sources = new Map(files.flatMap((file) => "text" in file ? [[file.path, file.text] as const] : []));
  const document = parse(sources.get("index.html") ?? "");
  const root = document.childNodes.find((node): node is Element => "tagName" in node && node.tagName === "html")!;
  const head = root.childNodes.find((node): node is Element => "tagName" in node && node.tagName === "head")!;
  const body = selectable && documentBody(document);
  if (body) markPreviewTargets(body);
  const templateImageOrigins = new Set<string>();

  function update(node: DefaultTreeAdapterTypes.ParentNode) {
    node.childNodes = node.childNodes.filter((child) => {
      if (!("tagName" in child)) return true;
      if (child.tagName === "base" || child.tagName === "meta" && child.attrs.some(({ name }) => name === "http-equiv")) return false;

      if (thumbnail || probe) {
        if (probe && child.tagName === "img") child.attrs = child.attrs.filter(attr => attr.name !== "loading");
        if (["script", "iframe", "embed", "object", "audio", "video", "portal", "template", "noscript"].includes(child.tagName)) return false;
        child.attrs = child.attrs.filter(({ name }) => name !== "autofocus" && !name.startsWith("on"));
      }
      const source = child.attrs.find(({ name }) => name === "src" || (name === "href" && child.tagName === "link"));
      if (!thumbnail && source && child.tagName === "img" && child.attrs.some(({ name }) => name === "data-website-template-image")) {
        const origin = templateAddress(source.value, "image")?.origin;
        if (origin && /^https:\/\/(?:[a-z0-9.-]+|\[[a-f0-9:]+\])(?::\d+)?$/i.test(origin)) templateImageOrigins.add(origin);
      }
      const path = source && resolvePath("index.html", source.value);
      if (source && path) {
        const content = sources.get(path);
        const isStylesheet = child.tagName === "link" && child.attrs.some(({ name, value }) => name === "rel" && value.toLowerCase() === "stylesheet");
        const bundledSource = content !== undefined && (child.tagName === "script" || isStylesheet);
        if (bundledSource) {
          source.value = child.tagName === "script"
            ? dataUrl("text/javascript", content)
            : dataUrl("text/css", replaceCssAssets(content, path, assets));
          child.attrs = child.attrs.filter(({ name }) => name !== "integrity" && name !== "crossorigin");
        } else if (assets.has(path)) {
          source.value = assets.get(path)!;
        }
      }

      if (thumbnail && child.tagName === "link" && !source?.value.startsWith("data:text/css;")) return false;
      const style = child.attrs.find(({ name }) => name === "style");
      if (style) style.value = replaceCssAssets(style.value, "index.html", assets);
      if (child.tagName === "style") {
        for (const text of child.childNodes) {
          if ("value" in text) text.value = replaceCssAssets(text.value, "index.html", assets);
        }
      }
      update(child);
      return true;
    });
  }

  update(document);
  if (thumbnail) {
    // A card must never run project code or contact third-party image and font hosts.
    const policy = "default-src 'none'; style-src 'unsafe-inline' data:; img-src data:; font-src data:; base-uri 'none'; form-action 'none'";
    const guard = parseFragment(`<meta http-equiv="Content-Security-Policy" content="${policy}"><style>html,body{overflow:hidden!important}*,*::before,*::after{animation:none!important;transition:none!important}</style>`);
    head.childNodes.unshift(...guard.childNodes);
    const body = documentBody(document);
    if (!body || !hasCoverContent(body)) return "";
    return serialize(document);
  }
  const scrollStyle = preventOverscroll ? "<style>html, body { overscroll-behavior: none !important; }</style>" : "";
  const selector = selectable ? `<style>${selectionStyles}</style>${selectionScript}` : "";
  const images = ["data:", ...templateImageOrigins].join(" ");
  const policy = `default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline' data:; img-src ${images}; font-src data:; media-src data:; base-uri 'none'; form-action 'none'`;
  if (probe) {
    // Measure static content with the same assets and styles, without starting another copy of the app.
    const check = `<script>(() => {
      ${layoutReport}
      addEventListener("message", event => {
        if (event.source !== parent || event.data?.type !== "usebydev-request-report") return;
        if (document.readyState !== "complete" || !document.documentElement.clientWidth) return;
        if (document.fonts?.status !== "loading") reportLayout();
      });
    })()</script>`;
    const guard = parseFragment(`<meta http-equiv="Content-Security-Policy" content="${policy}">${scrollStyle}<style>${selectionStyles}</style>${check}`);
    head.childNodes.unshift(...guard.childNodes);
    return serialize(document);
  }
  const frameHead = parseFragment(`<meta http-equiv="Content-Security-Policy" content="${policy}">${scrollStyle}${navigationScript}${selector}`);
  head.childNodes.unshift(...frameHead.childNodes);
  return serialize(document);
}
