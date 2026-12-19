import type { DatabaseSync } from "node:sqlite";
import { Issue, readSite } from "../../studio/model";
import { renderSite } from "../../studio/render";

export const frequency = 5 * 60_000;
export const threshold = 3;
const rolloutWindow = 10 * 60_000;

export type Check = {
  seq: number; studio: string | null; website: string | null; version: number | null;
  prior: number | null; invalid: number;
  at: number; lease: number; failures: number; kind: string; verified: number | null;
};
type Problem = "unreachable" | "response" | "revision" | "content";
type Probe = (item: Check) => Promise<Problem | null>;

function transaction<T>(db: DatabaseSync, operation: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const value = operation();
    db.exec("COMMIT");
    return value;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

// A stale response, a redirect or a host outage is not evidence of broken site content.
export async function probe(item: Check, origin: string, request = fetch): Promise<Problem | null> {
  const path = item.studio ? "/sites/" + item.studio : "/published/" + item.website;
  if (!/^\/(sites|published)\/[a-z0-9-]+$/i.test(path)) return "revision";
  try {
    const response = await request(new URL(path, origin), {
      signal: AbortSignal.timeout(6000), redirect: "manual", cache: "no-store", credentials: "omit",
    });
    if (response.status !== 200 || !response.headers.get("content-type")?.includes("text/html")) {
      await response.body?.cancel();
      return "response";
    }
    if (item.studio && response.headers.get("x-usebydev-version") !== String(item.version)) {
      await response.body?.cancel();
      return "revision";
    }
    const body = await response.text();
    const marker = item.studio ? "<main" : 'data-publication="' + item.website + '"';
    return body.includes(marker) && body.includes("</html>") ? null : "response";
  } catch { return "unreachable"; }
}

function renderable(raw: unknown) {
  if (typeof raw !== "string") return false;
  try {
    const site = readSite(JSON.parse(raw));
    return renderSite(site, { request: "preview" }).includes("<main");
  } catch { return false; }
}

function brokenContent(db: DatabaseSync, check: Check) {
  const row = db.prepare(`SELECT s.published,h.site FROM studio_sites s
    LEFT JOIN studio_history h ON h.id=s.id AND h.version=s.live
    WHERE s.id=? AND s.live=?`).get(check.studio, check.version);
  return !!row && (!renderable(row.published) || row.site !== row.published);
}

function changeLive(db: DatabaseSync, actor: string | null, source: number, expected: number, now: number) {
  const row = db.prepare(`SELECT past.studio, past.version, h.site, s.owner
    FROM deployment_events past
    JOIN deployment_checks valid ON valid.release=past.seq
    JOIN studio_history h ON h.id=past.studio AND h.version=past.version
    JOIN studio_sites s ON s.id=past.studio
    JOIN deployment_events current ON current.studio=s.id AND current.version=s.live
    JOIN deployment_checks active ON active.release=current.seq
    WHERE past.seq=? AND current.seq=? AND past.seq<current.seq
    AND active.due IS NOT NULL AND valid.verified IS NOT NULL AND valid.failures=0
    AND past.version<>s.live AND past.outcome='success'`).get(source, expected);
  if (!row || (actor !== null && actor !== row.owner) || !renderable(row.site))
    throw new Issue("The release changed or is no longer available.", 409);
  // Only switch the public copy. Drafts, edit history and listing preferences stay intact.
  db.prepare("UPDATE studio_sites SET live=?,published=?,updated=? WHERE id=?")
    .run(row.version, row.site, now, row.studio);
  const event = db.prepare(`INSERT INTO deployment_events(studio,name,version,outcome,at)
    VALUES(?,json_extract(?, '$.name'),?,'success',?)`).run(row.studio, row.site, row.version, now);
  db.prepare("UPDATE deployment_checks SET kind=?,source=? WHERE release=?")
    .run(actor === null ? "rollback" : "restore", source, event.lastInsertRowid);
  return Number(event.lastInsertRowid);
}

export function restoreRelease(db: DatabaseSync, actor: string, source: number, expected: number) {
  return transaction(db, () => changeLive(db, actor, source, expected, Date.now()));
}

function claim(db: DatabaseSync, now: number, release?: number) {
  return transaction(db, () => {
    const item = db.prepare(`SELECT e.seq,e.studio,e.website,e.version,e.at,c.lease,c.kind,c.failures,c.verified,c.prior,c.invalid
      FROM deployment_checks c JOIN deployment_events e ON c.release=e.seq
      WHERE c.due<=? ${release === undefined ? "" : "AND c.release=?"}
      ORDER BY c.due, c.release LIMIT 1`).get(...(release === undefined ? [now] : [now, release])) as Check | undefined;
    if (!item) return;
    // A server restart can reclaim an interrupted check. A late response loses its lease.
    item.lease++;
    db.prepare("UPDATE deployment_checks SET lease=?,due=? WHERE release=?").run(item.lease, now + 30_000, item.seq);
    return item;
  });
}

export async function checkNext(db: DatabaseSync, run: Probe, now = Date.now(), release?: number) {
  const item = claim(db, now, release);
  if (!item) return false;
  let problem: Problem | null;
  try { problem = await run(item); } catch { problem = "unreachable"; }
  transaction(db, () => {
    const active = db.prepare("SELECT 1 FROM deployment_checks WHERE release=? AND due IS NOT NULL AND lease=?")
      .get(item.seq, item.lease);
    if (!active) return;
    if (item.studio && brokenContent(db, item)) problem = "content";
    const failures = problem ? item.failures + 1 : 0;
    const invalid = problem === "content" ? item.invalid + 1 : 0;
    const delay = !failures ? frequency : failures < threshold ? 15_000 : 60_000;
    db.prepare(`UPDATE deployment_checks SET checked=?,due=?,problem=?,failures=?,invalid=?,
      alerted=CASE WHEN ?>=? THEN COALESCE(alerted,?) ELSE NULL END,
      verified=CASE WHEN ?=0 THEN ? ELSE verified END WHERE release=?`)
      .run(now, now + delay, problem, failures, invalid, failures, threshold, now, failures, now, item.seq);

    // Never undo a later publish, an explicit restore or a healthy release during an outage.
    // A check triggered by a single publish only records health.
    if (release !== undefined || invalid < threshold || !item.prior || !item.studio ||
        item.kind !== "publish" || item.verified !== null || now - item.at > rolloutWindow) return;
    const previous = db.prepare(`SELECT e.seq,h.site FROM deployment_events e
      JOIN deployment_checks c ON c.release=e.seq
      JOIN studio_history h ON h.id=e.studio AND h.version=e.version
      WHERE e.studio=? AND e.seq=? AND e.version<>? AND c.verified IS NOT NULL AND c.failures=0`)
      .get(item.studio, item.prior, item.version);
    if (previous && renderable(previous.site))
      changeLive(db, null, Number(previous.seq), item.seq, now);
  });
  return true;
}
