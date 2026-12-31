import { call } from "../studio/client";
import { Issue } from "../studio/model";
import { fileType, maxFile, type Resource } from "../studio/resources";
import type { BriefImage } from "./brief-images";

async function raster(file: File, side: number) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const w = image.naturalWidth,
      h = image.naturalHeight;
    if (!w || !h || w * h > 36000000) throw Error();
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, side / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } catch {
    throw new Issue("Choose a readable image under 36 megapixels.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function prepareAsset(file: File) {
  const filename = file.name,
    type = fileType(filename);
  if (!type || !file.size || file.size > maxFile) throw new Issue("Choose a supported file up to 4 MB.");
  const thumbnail = type.startsWith("image/") ? await raster(file, 80) : "";
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Issue("Could not read your file. Please retry."));
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(file);
  });
  return { data, file: { type, filename, thumbnail, size: file.size } };
}

export async function assetFile(user: string, item: Resource, signal: AbortSignal) {
  if (!item.file) throw new Issue("Refresh to find this file.");
  const { data } = await call<{ data: string }>(user, "readResource", { id: item.id }, signal);
  const raw = atob(data);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return new File([bytes], item.file.filename, { type: item.file.type });
}

export async function referenceImage(file: File): Promise<BriefImage> {
  for (const size of [1152, 840, 640]) {
    const src = await raster(file, size);
    if (src.length <= 600000) return { src, name: file.name, id: crypto.randomUUID() };
  }
  throw new Issue("Choose a smaller image for this draft.");
}
