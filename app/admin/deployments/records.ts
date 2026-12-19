import type { DatabaseSync } from "node:sqlite";
import type { Deployment } from "./model";

export function recordWebsite(db: DatabaseSync, name: string, publication: string | null, at: number, failedRevision?: string, retries = 0) {
  const event = db.prepare(`INSERT INTO deployment_events (website, name, outcome, at)
    VALUES (?, ?, ?, ?)`).run(publication ?? failedRevision ?? null, name.slice(0, 200), publication ? "success" : "storage", at);
  if (retries) db.prepare("UPDATE deployment_checks SET retries=? WHERE release=?").run(retries, event.lastInsertRowid);
  return Number(event.lastInsertRowid);
}

// Ignore invalid or unauthorised requests. Only an owner attempting to publish
// an existing design can create a Studio failure record.
export function recordStudioFailure(db: DatabaseSync, owner: string, id: string, conflict: boolean, attempted?: unknown) {
  const version = typeof attempted === "number" && Number.isSafeInteger(attempted) && attempted > 0 ? attempted : null;
  db.prepare(`INSERT INTO deployment_events (studio, name, version, outcome, at)
    SELECT s.id, json_extract(COALESCE(h.site, s.site), '$.name'), ?, ?, ?
    FROM studio_sites s LEFT JOIN studio_history h ON h.id = s.id AND h.version = ?
    WHERE s.id = ? AND s.owner = ?`)
    .run(version, conflict ? "conflict" : "storage", Date.now(), version, id, owner);
}

type Event = {
  seq: number;
  studio: string | null;
  website: string | null;
  name: string;
  version: number | null;
  outcome: "success" | "conflict" | "storage";
  at: number;
};

export function deploymentRows(db: DatabaseSync, published: ReadonlySet<string>, actor?: string): Deployment[] {
  const rows: Deployment[] = [];
  const sites = db.prepare(`SELECT id, live, owner, json_extract(published, '$.name') AS name
    FROM studio_sites WHERE live IS NOT NULL AND json_valid(published)`).all();
  const live = new Map(sites.map(site => [String(site.id), Number(site.live)]));
  const owners = new Set(sites.filter(site => site.owner === actor).map(site => String(site.id)));
  const checks = new Map(db.prepare(`SELECT release,kind,due,checked,verified,failures,problem,retries,alerted
    FROM deployment_checks`).all().map(check => [Number(check.release),check]));
  const active = new Map<string, { event: Event; row: Deployment }>();
  const current = new Set<string>();
  const open = new Map<string, Deployment>();
  const candidates = new Map<string, { site: string; version: number; name: string }>();
  if (actor) {
    const drafts = db.prepare(`SELECT id, version, json_extract(site, '$.name') AS name
      FROM studio_sites WHERE owner = ? AND live IS NOT version AND json_valid(site)`).all(actor);
    for (const row of drafts) {
      const site = String(row.id);
      candidates.set(site, { site, version: Number(row.version), name: String(row.name) });
    }
  }
  const events = db.prepare(`SELECT seq, studio, website, name, version, outcome, at
    FROM deployment_events ORDER BY seq DESC`).all() as unknown as Event[];
  for (const item of events) {
    const studio = item.studio;
    const site = studio || item.website;
    const key = studio ? "s:" + studio : "w:" + site;
    const failed = item.outcome !== "success";
    const deployed = studio ? live.get(studio) === item.version : !!site && published.has(site);
    const status = failed ? "Failed" : current.has(key) ? "Previous" : deployed ? "Live" : "Offline";
    // Compare by immutable site/revision ID, never by title. A historical
    // failure with no ID cannot safely be matched to another project.
    const issueKey = site ? key : "event:" + item.seq;
    const recovered = failed && current.has(issueKey);
    const prior = open.get(issueKey);
    if (!failed) current.add(key);
    rows.push({
      id: "release-" + item.seq, project: item.name, target: studio ? "Studio" : "Website", status,
      version: item.version != null ? "v" + item.version : item.website?.slice(0, 8) ?? "—", at: item.at,
      href: status === "Live" && site ? (studio ? "/sites/" : "/published/") + encodeURIComponent(site) : undefined,
      issue: item.outcome === "success" ? undefined : item.outcome,
    });
    const row = rows[rows.length - 1];
    const check = checks.get(item.seq);
    if (check) {
      if (check.kind === "restore" || check.kind === "rollback") row.restored = check.kind;
      if (check.retries) row.retries = Number(check.retries);
      if (check.due !== null) {
        row.health = {
          status: check.alerted !== null ? "unhealthy" : check.failures ? "checking" :
            check.checked !== null ? "healthy" : "pending",
          checked: check.checked === null ? null : Number(check.checked),
          failures: Number(check.failures),
          problem: (check.problem ?? undefined) as NonNullable<Deployment["health"]>["problem"],
        };
        if (check.alerted !== null) row.attention = 1;
        if (studio && owners.has(studio) && status === "Live") active.set(studio, { event:item, row });
      } else if (studio && check.verified !== null && !check.failures && item.version !== null) {
        const latest = active.get(studio);
        if (latest && latest.event.version !== item.version) {
          row.restore = { source:item.seq, current:latest.event.seq, version:item.version, name:item.name };
          latest.row.restore ??= row.restore;
        }
      }
    }
    if (failed) {
      if (recovered) row.recovered = true;
      else if (prior) prior.attention = (prior.attention ?? 1) + 1;
      else {
        row.attention = 1;
        if (studio) row.retry = candidates.get(studio);
        open.set(issueKey, row);
      }
    }
  }

  // Historical site snapshots prove a site exists, but do not identify
  // the publication time. Never present a draft edit or backup as a deploy.
  for (const site of sites) {
    const id = String(site.id);
    if (!current.has("s:" + id)) rows.push({
      id: "studio-" + id, project: String(site.name || "Studio site"), target: "Studio",
      version: "v" + site.live, status: "Live", at: null, href: "/sites/" + encodeURIComponent(id),
    });
  }
  const earlier = Array.from(published).filter(id => !current.has("w:" + id));
  if (earlier.length) {
    const names = new Map<string, string>();
    for (const row of db.prepare(`SELECT name, json_extract(data, '$.project.publishedSite') AS publication
      FROM studio_backups WHERE json_valid(data) ORDER BY updated DESC`).iterate()) {
      if (typeof row.publication === "string" && !names.has(row.publication)) names.set(row.publication, String(row.name));
    }
    for (const id of earlier) rows.push({
      id: "web-" + id, project: names.get(id) || "Website " + id.slice(0, 8), target: "Website",
      version: id.slice(0, 8), status: "Live", at: null, href: "/published/" + encodeURIComponent(id),
    });
  }
  return rows;
}
