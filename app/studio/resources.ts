export const fileTypes: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  webm: "video/webm",
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
};
export const maxFile = 4 * 1024 * 1024;
export type Resource = {
  id: string;
  version: number;
  kind: "asset" | "brand" | "prompt";
  name: string;
  folder: string;
  favorite: boolean;
  text: string;
  logo?: string;
  primary?: string;
  secondary?: string;
  typography?: string;
  style?: string;
  tone?: string;
  file?: { type: string; filename: string; size: number; thumbnail: string };
};

export function brandBrief(item: Resource) {
  return [
    "Use the " + item.name + " brand identity.",
    item.text,
    "Brand colours: " + item.primary + " and " + item.secondary + ".",
    item.typography && "Typography: " + item.typography,
    item.style && "Visual style: " + item.style,
    item.tone && "Writing style: " + item.tone,
  ]
    .filter(Boolean)
    .join("\n");
}

export function fileType(filename: string) {
  const ext = filename.toLowerCase().split(".").pop()!;
  return filename.includes(".") && Object.hasOwn(fileTypes, ext) ? fileTypes[ext] : "";
}
