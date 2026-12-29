export type WebsiteFile = { path: string; text: string } | { path: string; asset: string };

export const maxWebsiteCodeBytes = 384 * 1024;
export const maxWebsiteFiles = 32;
export const maxWebsiteImageBytes = 512 * 1024;

export function isWebsiteFolder(path: string) {
  return path.length <= 150 && /^(?:[a-z\d][\w-]*\/){0,3}[a-z\d][\w-]*$/i.test(path);
}

export function validWebsiteFolders(input: unknown): input is string[] {
  return Array.isArray(input) && input.length <= 64 && input.every(p => typeof p === "string" && isWebsiteFolder(p));
}

export function isWebsiteImagePath(path: string) {
  return path.length <= 160 && /^(?:[a-z\d][\w-]*\/){0,4}[a-z\d][\w.-]*\.(png|jpe?g|webp)$/i.test(path);
}

// Only raster data and the two bundled images are valid. Never accept a
// filesystem path or remote URL from a project or an imported backup.
export function imageBytes(path: string, asset: string) {
  if (!isWebsiteImagePath(path)) return;
  if (/\.webp$/i.test(path) && (asset === "/salon-preview.webp" || asset === "/vehicle-preview.webp")) return 0;
  const extension = path.split(".").at(-1)!.toLowerCase();
  const mime = extension === "jpg" ? "jpeg" : extension;
  const prefix = "data:image/" + mime + ";base64,";
  if (!asset.startsWith(prefix) || asset.length > prefix.length + 4 * Math.ceil(maxWebsiteImageBytes / 3)) return;
  const data = asset.slice(prefix.length);
  if (data.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return;
  const header = atob(data.slice(0, 16));
  if (mime === "png" ? !header.startsWith("\x89PNG\r\n\x1a\n")
    : mime === "jpeg" ? !header.startsWith("\xff\xd8\xff")
    : !(header.startsWith("RIFF") && header.slice(8) === "WEBP")) return;
  return data.length / 4 * 3 - (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0);
}

export function sameWebsiteFile(left: WebsiteFile | undefined, right: WebsiteFile | undefined) {
  if (!left || !right) return left === right;
  return left.path === right.path && ("text" in left ? "text" in right && left.text === right.text : "asset" in right && left.asset === right.asset);
}

export function sameWebsiteFiles(left: WebsiteFile[] | undefined, right: WebsiteFile[] | undefined) {
  if (left === right) return true;
  if (!left || !right || left.length !== right.length) return false;
  return left.every((file, index) => sameWebsiteFile(file, right[index]));
}

export function isWebsiteTextPath(path: string) {
  return path.length <= 160 && /^(?:[a-z\d][\w-]*\/){0,4}[a-z\d][\w.-]*\.(html|css|js|json)$/i.test(path);
}

export function parseWebsiteFiles(input: unknown): WebsiteFile[] | undefined {
  if (!Array.isArray(input) || input.length > maxWebsiteFiles) return;

  const files = new Map<string, WebsiteFile>();
  const encoder = new TextEncoder();
  let bytes = 0;
  let images = 0;
  for (const file of input) {
    if (!file || typeof file.path !== "string" || files.has(file.path.toLowerCase())) return;
    const { path } = file;
    const key = path.toLowerCase();

    if (typeof file.text === "string" && isWebsiteTextPath(path)) {
      bytes += encoder.encode(file.text).byteLength;
      if (bytes > maxWebsiteCodeBytes) return;
      files.set(key, { path, text: file.text });
    } else if (typeof file.asset === "string") {
      const size = imageBytes(path, file.asset);
      if (size === undefined || (images += size) > maxWebsiteImageBytes) return;
      files.set(key, { path, asset: file.asset });
    } else {
      return;
    }
  }

  if (files.get("index.html")?.path !== "index.html") return;
  return [...files.values()];
}
