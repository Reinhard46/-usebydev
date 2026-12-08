export type WebsiteFile = { path: string; text: string } | { path: string; asset: string };

export const maxWebsiteCodeBytes = 384 * 1024;
const maxFiles = 32;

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
  if (!Array.isArray(input) || input.length > maxFiles) return;

  const files = new Map<string, WebsiteFile>();
  const encoder = new TextEncoder();
  let bytes = 0;
  for (const file of input) {
    if (!file || typeof file.path !== "string" || files.has(file.path.toLowerCase())) return;
    const { path } = file;
    const key = path.toLowerCase();

    if (typeof file.text === "string" && isWebsiteTextPath(path)) {
      bytes += encoder.encode(file.text).byteLength;
      if (bytes > maxWebsiteCodeBytes) return;
      files.set(key, { path, text: file.text });
    } else if (path === "assets/salon-preview.webp" && file.asset === "/salon-preview.webp"
      || path === "assets/vehicle-preview.webp" && file.asset === "/vehicle-preview.webp") {
      files.set(key, { path, asset: file.asset });
    } else {
      return;
    }
  }

  if (files.get("index.html")?.path !== "index.html") return;
  return [...files.values()];
}
