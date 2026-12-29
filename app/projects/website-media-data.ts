export type MediaChange = {
  kind: "image";
  src: string;
  mobileSrc?: string;
  alt: string;
  fit?: "cover" | "contain";
};

export type MediaItem = { name: string; src: string };
export type Crop = { x: number; y: number; zoom: number; fit: "cover" | "contain"; aspect: number };
export const originalCrop: Crop = { x: 50, y: 50, zoom: 1, fit: "cover", aspect: 0 };
export const maxClipBytes = 180 * 1024;
export function isClip(src: string) {
  return /^data:video\/(?:mp4|webm);base64,/.test(src);
}
export function isPhoto(src: string) {
  return /^data:image\/(?:jpeg|png|webp);base64,/.test(src);
}
export function validMediaSource(src: unknown): src is string {
  if (typeof src !== "string" || src.length > 260000 || (!isPhoto(src) && !isClip(src))) return false;
  const data = src.slice(src.indexOf(",") + 1);
  return data.length > 0 && data.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(data);
}

export function validateMediaChange(change: MediaChange) {
  if (!validMediaSource(change.src) || (change.mobileSrc !== undefined &&
      (!isPhoto(change.src) || !validMediaSource(change.mobileSrc) || !isPhoto(change.mobileSrc)))) {
    throw new Error("Choose a supported photo or short clip.");
  }
}

// The same presentation rules are used in the temporary preview and the saved website.
export function mediaStyle(previous: string, fit?: Crop["fit"]) {
  const base = "max-width:100%;height:auto;";
  const style = previous.startsWith(base) ? previous : base + previous;
  if (!fit) return style;
  return style.replace(/;?object-fit:\s*(?:cover|contain);?$/i, "") + ";object-fit:" + fit + ";";
}
