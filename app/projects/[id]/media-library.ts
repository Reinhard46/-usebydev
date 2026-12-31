import { isClip, isPhoto, maxClipBytes, validMediaSource, type MediaItem, type Crop } from "../website-media-data";

export function readable(src: string) {
  return src.startsWith("data:image/svg+xml;charset=utf-8,") || (isPhoto(src) && src.length <= 700000) || src === "/vehicle-preview.webp" || src === "/salon-preview.webp"
    || validMediaSource(src);
}

export async function decodePhoto(src: string) {
  if (!readable(src) || isClip(src)) throw Error("Choose an image from the library.");
  const image = new Image();
  image.src = src;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 36000000)
    throw Error("Choose a photo under 36 megapixels.");
  return image;
}

export function cropPhoto(image: HTMLImageElement, crop: Crop, limit = 162000) {
  const w = image.naturalWidth, h = image.naturalHeight;
  const ratio = crop.aspect || w / h;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Image editing is unavailable in this browser.");
  ctx.imageSmoothingQuality = "high";
  for (const size of [1440, 1080, 840, 640, 480, 360, 240]) {
    const edge = Math.min(size, Math.max(w,h));
    canvas.width = Math.max(1, Math.round(edge * Math.min(1, ratio)));
    canvas.height = Math.max(1, Math.round(edge / Math.max(1, ratio)));
    const scale = (crop.fit === "contain" ? Math.min : Math.max)(canvas.width / w, canvas.height / h) * crop.zoom;
    ctx.drawImage(image, (canvas.width - w * scale) * crop.x / 100, (canvas.height - h * scale) * crop.y / 100, w * scale, h * scale);
    // Both WebP and the browser's PNG fallback retain transparent logo backgrounds.
    const src = canvas.toDataURL("image/webp", .87);
    if (src.length <= limit && isPhoto(src)) return src;
  }
  throw Error("This photo is still too large. Choose a smaller image.");
}

async function fileSource(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error("Couldn’t read this file. Try again."));
    reader.readAsDataURL(file);
  });
}

export async function prepareUpload(file: File) {
  const clip = ["video/mp4","video/webm"].includes(file.type);
  if (clip) {
    if (file.size > maxClipBytes) throw Error("Choose a short MP4 or WebM clip up to 180 KB.");
    const src = await fileSource(file);
    const video = document.createElement("video");
    await new Promise<void>((resolve,reject) => {
      const fail = () => reject(Error("Choose a playable MP4 or WebM clip."));
      const timeout = window.setTimeout(fail, 8000);
      video.onloadeddata = () => { clearTimeout(timeout); if (video.videoWidth) resolve(); else fail(); };
      video.onerror = () => { clearTimeout(timeout); fail(); };
      video.muted = true;
      video.src = src;
    });
    return { name: file.name, src };
  }
  if (!["image/png","image/jpeg","image/webp","image/svg+xml"].includes(file.type) || !file.size || file.size > 12 * 1024 * 1024)
    throw Error("Choose a PNG, JPG or WebP up to 12 MB, or a short MP4 or WebM.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 36000000)
      throw Error("Choose a photo under 36 megapixels.");
    const src = cropPhoto(image,{ aspect:0, fit:"cover", zoom:1, x:50, y:50 },240000);
    return {name: file.name.replace(/\.[^.]+$/, "") + (src.startsWith("data:image/webp") ? ".webp" : ".png"),src};
  } finally { URL.revokeObjectURL(url); }
}

// Only applied media goes into the website. Unused uploads stay in the local project library.
export async function library(scope: string, add: MediaItem[] = [], remove?: string): Promise<MediaItem[]> {
  const db = await new Promise<IDBDatabase>((resolve,reject) => {
    const request = indexedDB.open("usebydev.project.media",1);
    request.onupgradeneeded = () => request.result.createObjectStore("uploads");
    request.onerror = () => reject();
    request.onsuccess = () => resolve(request.result);
  });
  try {
    return await new Promise<MediaItem[]>((resolve,reject) => {
      const writing = !!add.length || !!remove;
      const tx = db.transaction("uploads",writing ? "readwrite" : "readonly");
      const store = tx.objectStore("uploads");
      const request = store.get(scope);
      let result: MediaItem[] = [];
      request.onsuccess = () => {
        const previous: MediaItem[] = Array.isArray(request.result) ? request.result : [];
        const seen = new Set<string>();
        result = [...add,...previous].filter(item => {
          if (!item || typeof item.name !== "string" || !validMediaSource(item.src)
            || item.src === remove || seen.has(item.src)) return false;
          seen.add(item.src);
          return true;
        });
        if (result.length > 50) {tx.abort(); return;}
        if (writing) store.put(result,scope);
      };
      tx.onabort = () => reject();
      tx.oncomplete = () => resolve(result);
    });
  } finally { db.close(); }
}
