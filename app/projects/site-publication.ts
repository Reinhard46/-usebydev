import { createHash, randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseSiteContent } from "./site-content";
import type { SiteContent } from "./site-content";
import { parseWebsiteFiles } from "./website-code-data";
import type { WebsiteFile } from "./website-code-data";
import { websiteFavicon } from "./website-favicon";

type PublishedSite = { site: SiteContent; files?: WebsiteFile[]; favicon?: string };

export function parsePublishedSite(input: unknown): PublishedSite | undefined {
  if (input && typeof input === "object" && "site" in input) {
    const site = parseSiteContent(input.site);
    const files = "files" in input ? parseWebsiteFiles(input.files) : undefined;
    const favicon = "favicon" in input ? websiteFavicon(input.favicon) : undefined;
    if (!site || ("files" in input && !files) || ("favicon" in input && !favicon)) return;
    return { site, files, favicon };
  }
  const site = parseSiteContent(input);
  if (site) return { site };
}

const directory = () => process.env.USEBYDEV_PUBLISHED_DIRECTORY || join(process.cwd(), ".usebydev", "published");

// A failed write and a later successful write of the same revision share an ID.
export function publicationRevision(publication: PublishedSite) {
  const json = JSON.stringify(publication.files || publication.favicon ? publication : publication.site);
  const id = createHash("sha256").update(json).digest("hex").slice(0, 32);
  return { id, json };
}

export async function publishSite(publication: PublishedSite) {
  const { id, json } = publicationRevision(publication);
  const folder = directory();
  const temporary = join(folder, `${randomUUID()}.tmp`);
  await mkdir(folder, { recursive: true });
  try {
    await writeFile(temporary, json, { flag: "wx" });
    await rename(temporary, join(folder, `${id}.json`));
  } finally {
    await rm(temporary, { force: true });
  }
  return id;
}

// The admin directory needs publication state, never the contents of a site.
export async function publishedSiteIds() {
  const ids = new Set<string>();
  try {
    for (const entry of await readdir(directory(), { withFileTypes: true })) {
      if (entry.isFile() && /^[a-f0-9]{32}\.json$/.test(entry.name)) ids.add(entry.name.slice(0, 32));
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  return ids;
}

export async function loadPublishedSite(id: string) {
  if (!/^[a-f0-9]{32}$/.test(id)) return;
  try {
    return parsePublishedSite(JSON.parse(await readFile(join(directory(), `${id}.json`), "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
}
