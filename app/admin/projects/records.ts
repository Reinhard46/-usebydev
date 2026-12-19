import type { DatabaseSync } from "node:sqlite";
import type { DirectoryRow } from "./project-directory";

type StoredRow = Omit<DirectoryRow, "status"> & { publication: string | null; live: number | null };

// Only metadata leaves the database. Project IDs are unique within an account.
export function directoryRows(db: DatabaseSync, published: ReadonlySet<string>): DirectoryRow[] {
  const rows = db.prepare(`
    WITH latest AS (
      SELECT owner, id, max(version) AS version FROM studio_backups GROUP BY owner, id
    ), saved AS (
      SELECT b.owner, b.id, b.name, b.updated,
        CASE WHEN json_valid(b.data) THEN json_extract(b.data, '$.project.target') END AS platform,
        CASE WHEN json_valid(b.data) THEN json_extract(b.data, '$.project.publishedSite') END AS publication
      FROM latest JOIN studio_backups b USING(owner, id, version)
    ), directory AS (
      SELECT b.id, b.name, u.email AS owner, b.updated, b.platform, b.publication, s.live, 'Backup' AS source
      FROM saved b JOIN user u ON u.id = b.owner
      LEFT JOIN studio_sites s ON s.owner = b.owner AND s.id = b.publication
      UNION ALL
      SELECT s.id, CASE WHEN json_valid(s.site) THEN json_extract(s.site, '$.name') END AS name,
        u.email AS owner, s.updated, 'web', NULL, s.live, 'Studio'
      FROM studio_sites s JOIN user u ON u.id = s.owner
      WHERE NOT EXISTS (SELECT 1 FROM saved b WHERE b.owner = s.owner AND b.publication = s.id)
    )
    SELECT * FROM directory ORDER BY updated DESC, owner, id
  `).all() as unknown as StoredRow[];

  return rows.map(({ id, name, owner, updated, platform, publication, live, source }) => ({
    id, name: typeof name === "string" && name.trim() ? name : "Untitled project", owner, updated,
    platform: typeof platform === "string" ? platform : "", source,
    status: live != null || (publication && published.has(publication)) ? "Live"
      : publication ? "Unknown" : "Draft",
  }));
}
