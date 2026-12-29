import type { WebsiteFile } from "./website-code-data";

async function loadAsset(asset: string, signal: AbortSignal) {
  if (asset.startsWith("data:image/")) return asset;
  const response = await fetch(asset, { signal });
  if (!response.ok) throw new Error("Website image unavailable.");
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function loadWebsiteAssets(files: WebsiteFile[], signal: AbortSignal) {
  const entries = await Promise.allSettled(files.flatMap((file) => "asset" in file
    ? [loadAsset(file.asset, signal).then((url) => [file.path, url] as const)] : []));
  return new Map(entries.flatMap((entry) => entry.status === "fulfilled" ? [entry.value] : []));
}
