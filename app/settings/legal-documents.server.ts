import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { packageNotices } from "./legal-notices.server";
import packageLock from "../../package-lock.json";
import { cookiePolicy } from "./cookie-policy";
import { legalDocumentIds } from "./legal-data";
import type { LegalDocumentCatalog, LegalDocumentId, LegalReaderData, PublishedLegalDocument } from "./legal-data";

const maximumFileSize = 512 * 1024;

function publishedDocument(id: LegalDocumentId, version: string, text: string): PublishedLegalDocument {
  const digest = createHash("sha256").update(JSON.stringify([id, version, text])).digest("hex");
  return { version, text, digest };
}

export function publishedLegalDocuments() {
  const published: LegalDocumentCatalog["published"] = {
    cookies: publishedDocument("cookies", cookiePolicy.version, cookiePolicy.text),
  };
  const path = process.env.USEBYDEV_LEGAL_DOCUMENTS_FILE;
  if (!path) return published;

  try {
    const info = statSync(path);
    if (!info.isFile() || info.size > maximumFileSize) return published;
    const data: Partial<Record<LegalDocumentId, { version?: unknown; text?: unknown }>> =
      JSON.parse(readFileSync(path, "utf8"));
    for (const id of legalDocumentIds) {
      const document = data?.[id];
      if (typeof document?.version !== "string" || !document.version.trim() || document.version.length > 80
        || typeof document.text !== "string" || !document.text.trim()) continue;
      const { version, text } = document;
      published[id] = publishedDocument(id, version, text);
    }
  } catch {
    console.error("Usebydev could not read its published legal documents.");
  }
  return published;
}

export function readerDocument(id: LegalDocumentId): LegalReaderData {
  const document = publishedLegalDocuments()[id] ?? null;
  return { id, document, packages: id === "licenses" && !document ? directPackageLicenses() : [] };
}

export function directPackageLicenses(): LegalDocumentCatalog["packages"] {
  licenseInventory ??= readPackageLicenses();
  return licenseInventory;
}

let licenseInventory: LegalDocumentCatalog["packages"] | undefined;

function readPackageLicenses(): LegalDocumentCatalog["packages"] {
  const packages: Record<string, { version?: string; license?: string }> = packageLock.packages;
  return Object.keys(packageLock.packages[""].dependencies).flatMap((name) => {
    const { version, license } = packages[`node_modules/${name}`] ?? {};
    if (!version || !license) return [];
    const notices = packageNotices(name, version, license);
    return [{ name, version, license, notices }];
  });
}
