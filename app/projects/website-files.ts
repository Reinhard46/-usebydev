import { siteDescription, siteTitle } from "./site-content";
import type { SiteContent } from "./site-content";
import { isWebsiteFolder, type WebsiteFile } from "./website-code-data";
import { websiteFavicon } from "./website-favicon";

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function exportMarkup(preview: HTMLElement, site: SiteContent) {
  const article = preview.cloneNode(true) as HTMLElement;
  article.removeAttribute("data-device");
  article.setAttribute("aria-label", siteTitle(site));

  for (const element of [article, ...article.querySelectorAll("[data-select-label], [data-project-selected], [data-project-hover]")]) {
    element.removeAttribute("data-select-label");
    element.removeAttribute("data-project-selected");
    element.removeAttribute("data-project-hover");
  }

  for (const button of article.querySelectorAll("[aria-pressed]")) button.setAttribute("aria-pressed", "false");
  article.querySelector(".preview-booking-panel")?.setAttribute("hidden", "");
  const selection = article.querySelector(".preview-site-selection");
  if (selection) {
    selection.textContent = "";
    if (site.template === "vehicles") selection.setAttribute("hidden", "");
  }

  if (site.template === "salon") {
    const photo = article.querySelector(".preview-site-photo img");
    if (photo) {
      photo.setAttribute("src", "assets/salon-preview.webp");
      for (const attribute of ["srcset", "sizes", "data-nimg"]) photo.removeAttribute(attribute);
    }
  }

  for (const [selector, tag] of [[".preview-site-heading", "h1"], [".preview-site-section-title", "h2"]]) {
    const original = article.querySelector(selector);
    if (!original) continue;
    const heading = article.ownerDocument.createElement(tag);
    for (const attribute of original.attributes) heading.setAttribute(attribute.name, attribute.value);
    heading.append(...original.childNodes);
    original.replaceWith(heading);
  }

  return article.outerHTML.replaceAll("><", ">\n<");
}

export async function loadWebsiteFiles(site: SiteContent, preview: HTMLElement | null, signal?: AbortSignal): Promise<WebsiteFile[]> {
  if (!preview) throw new Error("Open the website preview before exporting its files.");
  const markup = exportMarkup(preview, site);
  const [styles, script] = await Promise.all(["/website/site.css", "/website/site.js"].map(async (url) => {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error("Website files could not be loaded. Try again.");
    return response.text();
  }));

  const title = escapeHtml(siteTitle(site));
  const description = escapeHtml(siteDescription(site));
  const files: WebsiteFile[] = [
    { path: "index.html", text: `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>${title}</title>\n  <meta name="description" content="${description}">\n  <link rel="stylesheet" href="styles.css">\n  <script src="site.js" defer></script>\n</head>\n<body class="website-export">\n<main class="standalone-project-preview">\n${markup}\n</main>\n</body>\n</html>\n` },
    { path: "styles.css", text: styles.replaceAll('url("/vehicle-preview.webp")', 'url("assets/vehicle-preview.webp")') },
    { path: "site.js", text: script },
    { path: "website.json", text: `${JSON.stringify(site, null, 2)}\n` },
  ];

  if (site.template === "salon" || site.template === "vehicles") {
    const asset = site.template === "salon" ? "salon-preview.webp" : "vehicle-preview.webp";
    files.push({ path: `assets/${asset}`, asset: `/${asset}` });
  }
  return files;
}

export async function insertFavicon(text: string, favicon: string) {
  const { defaultTreeAdapter, html, parse, serialize } = await import("parse5");
  const document = parse(text);
  const root = document.childNodes.find((node) => "tagName" in node && node.tagName === "html");
  if (!root || !("childNodes" in root)) return text;
  const head = root.childNodes.find((node) => "tagName" in node && node.tagName === "head");
  if (!head || !("childNodes" in head)) return text;
  head.childNodes = head.childNodes.filter((node) => !("tagName" in node && node.tagName === "link"
    && node.attrs.some(({ name, value }) => name === "rel" && value.toLowerCase().split(/\s+/).includes("icon"))));
  defaultTreeAdapter.appendChild(head, defaultTreeAdapter.createElement("link", html.NS.HTML, [
    { name: "rel", value: "icon" }, { name: "type", value: "image/png" }, { name: "href", value: favicon },
  ]));
  return serialize(document);
}

export async function downloadWebsiteFiles(name: string, files: WebsiteFile[], icon?: string, folders: string[] = []) {
  const { strToU8, zipSync } = await import("fflate");
  const favicon = websiteFavicon(icon);
  const contents = await Promise.all(files.map(async (file) => {
    if ("text" in file) {
      const text = favicon && file.path === "index.html" ? await insertFavicon(file.text, favicon) : file.text;
      return [file.path, strToU8(text)] as const;
    }
    const response = await fetch(file.asset);
    if (!response.ok) throw new Error("A website asset could not be downloaded. Try again.");
    return [file.path, new Uint8Array(await response.arrayBuffer())] as const;
  }));
  const directories = folders.filter(isWebsiteFolder).map(path => [path + "/", new Uint8Array()] as const);
  const archive = zipSync(Object.fromEntries([...directories, ...contents]));
  const url = URL.createObjectURL(new Blob([new Uint8Array(archive)], { type: "application/zip" }));
  const link = document.createElement("a");
  const filename = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
  link.href = url;
  link.download = `${filename || "website"}.zip`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
