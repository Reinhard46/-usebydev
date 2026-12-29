import { parse, type DefaultTreeAdapterTypes } from "parse5";
import {
  imageBytes, isWebsiteFolder, isWebsiteImagePath, isWebsiteTextPath,
  maxWebsiteCodeBytes, maxWebsiteFiles, maxWebsiteImageBytes, parseWebsiteFiles, validWebsiteFolders,
  type WebsiteFile,
} from "../website-code-data";

export type FileSet = { files: WebsiteFile[]; folders: string[] };

export function parseFileSet(value: unknown): FileSet | undefined {
  if (!value || typeof value !== "object" || !("files" in value) || !("folders" in value)) return;
  const files = parseWebsiteFiles(value.files);
  if (files && validWebsiteFolders(value.folders)) return { files, folders: value.folders };
}

export const basename = (path: string) => path.slice(path.lastIndexOf("/") + 1);
export const directory = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));
export const inFolder = (folder: string, name: string) => folder ? folder + "/" + name : name;
export const locked = (path: string) => ["index.html", "website.json"].includes(path.toLowerCase());

export function foldersOf({files, folders}: FileSet) {
  const paths = new Set<string>();
  for (const path of [...folders, ...files.map(file => directory(file.path))]) {
    for (let part = path; part; part = directory(part)) paths.add(part);
  }
  return [...paths].sort((a, b) => a.localeCompare(b));
}

export function validateDestination(set: FileSet, path: string, kind: "folder" | "text" | "image", from?: string) {
  if (kind === "folder" ? !isWebsiteFolder(path) : kind === "text" ? !isWebsiteTextPath(path) : !isWebsiteImagePath(path)) {
    return kind === "folder" ? "Use letters, numbers, hyphens or underscores, up to four folders deep."
      : kind === "image" ? "Choose a relative PNG, JPG or WebP path." : "Enter a relative .html, .css, .js or .json file path.";
  }
  if (locked(path)) return "That name is reserved for the website.";
  const folders = foldersOf(set);
  if (set.files.some(file => file.path !== from && file.path.toLowerCase() === path.toLowerCase())
      || folders.some(folder => folder.toLowerCase() === path.toLowerCase())) return "That name is already in use.";
  for (let part = directory(path); part; part = directory(part)) {
    const parent = folders.find(folder => folder.toLowerCase() === part.toLowerCase());
    if (parent && parent !== part) return "Match the spelling of the existing folder “" + parent + "”.";
  }
  if (kind === "folder" && set.folders.length >= 64) return "This project already has 64 folders.";
  if (kind !== "folder" && !from && set.files.length >= maxWebsiteFiles) return "This project already has 32 files.";
}

export function sizeIssue(files: WebsiteFile[]) {
  if (files.length > maxWebsiteFiles) return "Keep up to 32 files per website.";
  const encoder = new TextEncoder();
  let bytes = 0, images = 0;
  for (const file of files) {
    if ("text" in file) bytes += encoder.encode(file.text).length;
    else {
      const size = imageBytes(file.path, file.asset);
      if (size === undefined) return "Choose a valid PNG, JPG or WebP image with a matching extension.";
      images += size;
    }
  }
  if (bytes > maxWebsiteCodeBytes) return "Keep website code under 384 KB in total.";
  if (images > maxWebsiteImageBytes) return "Keep uploaded images under 512 KB in total.";
}

export async function importFiles(set: FileSet, folder: string, uploads: File[], onlyImages: boolean) {
  if (set.files.length + uploads.length > maxWebsiteFiles) throw new Error("Keep up to 32 files per website.");
  const files = [...set.files];
  // Check the complete selection before reading anything. Never partially import a batch.
  for (const upload of uploads) {
    const path = inFolder(folder, upload.name.trim().replace(/\s+/g, "-"));
    const image = isWebsiteImagePath(path);
    const issue = validateDestination({...set, files}, path, onlyImages || image ? "image" : "text");
    if (issue) throw new Error(upload.name + " — " + issue);
    if (upload.size > (image ? maxWebsiteImageBytes : maxWebsiteCodeBytes)) throw new Error(upload.name + " is too large.");
    files.push({path, text: ""});
  }
  for (const [i, upload] of uploads.entries()) {
    const index = set.files.length + i;
    const {path} = files[index];
    const bytes = new Uint8Array(await upload.arrayBuffer());
    if (isWebsiteImagePath(path)) {
      const extension = path.split(".").at(-1)!.toLowerCase();
      let binary = "";
      for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
      const asset = "data:image/" + (extension === "jpg" ? "jpeg" : extension) + ";base64," + btoa(binary);
      if (imageBytes(path, asset) === undefined) throw new Error("Invalid image or mismatched extension for " + upload.name + ".");
      const preview = new Image();
      preview.src = asset;
      try { await preview.decode(); } catch { throw new Error("Could not open " + upload.name + ". Choose a valid image."); }
      files[index] = {path, asset};
    } else {
      let text: string;
      try { text = new TextDecoder("utf-8", {fatal: true}).decode(bytes); }
      catch { throw new Error("Choose a UTF-8 text file."); }
      if (text.includes("\0")) throw new Error("Binary content is not supported in code files.");
      files[index] = {path, text: text.replace(/\r\n?/g, "\n")};
    }
    const issue = sizeIssue(files);
    if (issue) throw new Error(issue);
  }
  return files;
}

function relative(source: string, target: string) {
  const from = directory(source).split("/").filter(Boolean);
  const to = target.split("/");
  while (from.length && from[0] === to[0]) { from.shift(); to.shift(); }
  return [...from.map(() => ".."), ...to].join("/");
}

function localPath(source: string, value: string) {
  if (!value || /^(?:[a-z][\w+.-]*:|\/\/|[#?])/i.test(value)) return;
  try {
    const url = new URL(value, "https://project.invalid/" + source);
    if (url.origin === "https://project.invalid") return decodeURIComponent(url.pathname.slice(1));
  } catch { /* Preserve malformed or external URLs verbatim. */ }
}

// Use source offsets to avoid reserializing unrelated HTML, user code and formatting.
function inspectHtml(text: string, rewrite?: (value: string) => string) {
  const doc = parse(text, {sourceCodeLocationInfo: true});
  const references = new Set<string>();
  const edits: {from: number; to: number; value: string}[] = [];
  let head = -1, body = -1;
  function walk(node: DefaultTreeAdapterTypes.ParentNode) {
    for (const child of node.childNodes) {
      if (!("tagName" in child)) continue;
      const loc = child.sourceCodeLocation;
      if (child.tagName === "head") head = loc?.endTag?.startOffset ?? -1;
      if (child.tagName === "body") body = loc?.endTag?.startOffset ?? -1;
      for (const attr of child.attrs) {
        if (!["src","href","poster"].includes(attr.name)) continue;
        const original = loc?.attrs?.[attr.name];
        const path = localPath("index.html", attr.value);
        if (path) references.add(path);
        if (!original || !rewrite) continue;
        const next = rewrite(attr.value);
        if (next !== attr.value) edits.push({from: original.startOffset, to: original.endOffset,
          value: attr.name + '="' + next.replaceAll("&", "&amp;").replaceAll('"', "&quot;") + '"'});
      }
      walk(child);
    }
  }
  walk(doc);
  for (const edit of edits.sort((a,b) => b.from - a.from)) text = text.slice(0,edit.from) + edit.value + text.slice(edit.to);
  return {text, references, head, body};
}

export function relocate(files: WebsiteFile[], source: string, destination: string, duplicate: boolean) {
  function update(file: WebsiteFile): WebsiteFile {
    const path = file.path === source ? destination : file.path;
    if ("asset" in file) return {...file, path};
    const rewrite = (value: string) => {
      const target = localPath(file.path, value);
      if (!target) return value;
      const moved = !duplicate && target === source;
      if (!moved && (directory(file.path) === directory(path) || value.startsWith("/") || !files.some(f => f.path === target))) return value;
      const result = moved ? destination : target;
      return (value.startsWith("/") ? "/" + result : relative(path, result)) + value.slice(value.split(/[?#]/)[0].length);
    };
    let text = file.text;
    if (/\.html$/i.test(file.path)) text = inspectHtml(text, rewrite).text;
    if (/\.css$/i.test(file.path)) {
      text = text.replace(/url\(\s*(["']?)([^'")\s]+)\1\s*\)/gi, (match, quote, value) => {
        const next = rewrite(value);
        return next === value ? match : "url(" + quote + next + quote + ")";
      });
    }
    return {path, text};
  }
  return duplicate ? [...files, update(files.find(f => f.path === source)!)] : files.map(update);
}

export function addToPage(files: WebsiteFile[], path: string) {
  const index = files.find(file => file.path === "index.html");
  if (!index || !("text" in index)) throw new Error("The home page is missing.");
  const {references, head, body} = inspectHtml(index.text);
  if (references.has(path)) throw new Error("This file is already referenced in index.html.");
  const style = /\.css$/i.test(path);
  const tag = style ? '<link rel="stylesheet" href="' + path + '">'
    : /\.js$/i.test(path) ? '<script src="' + path + '" defer></script>'
    : '<img src="' + path + '" alt="">';
  const at = style ? head : body;
  const text = at === -1 ? (style ? tag + "\n" + index.text : index.text + "\n" + tag)
    : index.text.slice(0, at) + tag + "\n" + index.text.slice(at);
  return files.map(file => file === index ? {...index, text} : file);
}
