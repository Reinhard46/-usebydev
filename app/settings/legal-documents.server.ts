import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import packageLock from "../../package-lock.json";
import { legalDocumentTitles } from "./legal-data";
import type { LegalDocumentCatalog, LegalDocumentId } from "./legal-data";

const documentIds = Object.keys(legalDocumentTitles) as LegalDocumentId[];
const maximumFileSize = 512 * 1024;

export function publishedLegalDocuments() {
  const published: LegalDocumentCatalog["published"] = {};
  const path = process.env.USEBYDEV_LEGAL_DOCUMENTS_FILE;
  if (!path) return published;

  try {
    const info = statSync(path);
    if (!info.isFile() || info.size > maximumFileSize) return published;
    const data: Partial<Record<LegalDocumentId, { version?: unknown; text?: unknown }>> =
      JSON.parse(readFileSync(path, "utf8"));
    for (const id of documentIds) {
      const document = data?.[id];
      if (typeof document?.version !== "string" || !document.version.trim() || document.version.length > 80
        || typeof document.text !== "string" || !document.text.trim()) continue;
      const { version, text } = document;
      const digest = createHash("sha256").update(JSON.stringify([id, version, text])).digest("hex");
      published[id] = { version, text, digest };
    }
  } catch {
    console.error("Usebydev could not read its published legal documents.");
  }
  return published;
}

export function directPackageLicenses(): LegalDocumentCatalog["packages"] {
  licenseInventory ??= readPackageLicenses();
  return licenseInventory;
}

let licenseInventory: LegalDocumentCatalog["packages"] | undefined;

function packageNotices(directory: string) {
  try {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
      entry.isFile() && /^(licen[cs]e|ofl|notice)(\.(txt|md))?$/i.test(entry.name)
        ? [{ file: entry.name, text: readFileSync(join(directory, entry.name), "utf8") }]
        : []);
  } catch {
    return [];
  }
}

function readPackageLicenses(): LegalDocumentCatalog["packages"] {
  const packages: Record<string, { version?: string; license?: string }> = packageLock.packages;
  return Object.keys(packageLock.packages[""].dependencies).flatMap((name) => {
    const { version, license } = packages[`node_modules/${name}`] ?? {};
    if (!version || !license) return [];
    const notices = packageNotices(join(process.cwd(), "node_modules", name));
    return [{ name, version, license, notices }];
  });
}
