import type { DatabaseSync } from "node:sqlite";
import { createHash, randomUUID } from "node:crypto";
import { field, identifier, Issue, readSite, record } from "./model";
import type { Design, Role } from "./model";

const initialized = new WeakSet<DatabaseSync>();
export function initialize(db: DatabaseSync) {
  if (initialized.has(db)) return db;
  db.exec(`
    CREATE TABLE IF NOT EXISTS workspace_resources(
      owner TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
      id TEXT NOT NULL, metadata TEXT NOT NULL, contents BLOB, updated INTEGER NOT NULL,
      PRIMARY KEY(owner,id)
    );
    CREATE TABLE IF NOT EXISTS studio_sites(
      id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
      version INTEGER NOT NULL, site TEXT NOT NULL, live INTEGER, published TEXT, listed INTEGER DEFAULT 0,
      updated INTEGER NOT NULL, request TEXT NOT NULL, UNIQUE(owner,request)
    );
    CREATE TABLE IF NOT EXISTS deployment_events (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      studio TEXT REFERENCES studio_sites(id) ON DELETE CASCADE,
      website TEXT,
      name TEXT NOT NULL,
      version INTEGER,
      outcome TEXT NOT NULL CHECK(outcome IN ('success', 'storage', 'conflict')),
      at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS deployments_by_studio ON deployment_events(studio, seq);
    CREATE TABLE IF NOT EXISTS deployment_checks (
      release INTEGER PRIMARY KEY REFERENCES deployment_events(seq) ON DELETE CASCADE,
      kind TEXT NOT NULL DEFAULT 'publish',
      source INTEGER, prior INTEGER, invalid INTEGER NOT NULL DEFAULT 0,
      due INTEGER, checked INTEGER, verified INTEGER,
      failures INTEGER NOT NULL DEFAULT 0,
      problem TEXT, alerted INTEGER, lease INTEGER NOT NULL DEFAULT 0,
      retries INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS deployment_schedule ON deployment_checks(due) WHERE due IS NOT NULL;
    CREATE INDEX IF NOT EXISTS deployments_by_website ON deployment_events(website, seq);
    CREATE TRIGGER IF NOT EXISTS deployment_published AFTER INSERT ON deployment_events
    WHEN NEW.outcome = 'success' BEGIN
      -- Remember only the actual live predecessor. Never revive a site across an unpublish.
      INSERT INTO deployment_checks(release, due, prior)
        VALUES(NEW.seq, NEW.at, (SELECT c.release FROM deployment_checks c
          JOIN deployment_events e ON e.seq=c.release
          WHERE e.studio=NEW.studio AND c.due IS NOT NULL AND c.verified IS NOT NULL AND c.failures=0
          ORDER BY c.release DESC LIMIT 1));
      UPDATE deployment_checks SET due = NULL, alerted = NULL WHERE release IN (
        SELECT seq FROM deployment_events WHERE studio = NEW.studio OR website = NEW.website
      ) AND due IS NOT NULL AND release<>NEW.seq;
    END;
    CREATE TRIGGER IF NOT EXISTS deployment_offline AFTER UPDATE OF live ON studio_sites
    WHEN NEW.live IS NULL BEGIN
      UPDATE deployment_checks SET due = NULL, alerted = NULL
        WHERE release IN (SELECT seq FROM deployment_events WHERE studio = NEW.id);
    END;
    CREATE VIEW IF NOT EXISTS deployment_alerts AS
      SELECT 'health-' || e.seq || '-' || c.alerted AS id, c.alerted AS at, 'health' AS reason
      FROM deployment_checks c JOIN deployment_events e ON e.seq=c.release
      WHERE c.alerted IS NOT NULL AND c.due IS NOT NULL
      UNION ALL
      SELECT 'publish-' || MIN(e.seq), MIN(e.at), 'publish' FROM deployment_events e
      WHERE e.outcome <> 'success' AND NOT EXISTS (
        SELECT 1 FROM deployment_events newer WHERE newer.seq > e.seq AND newer.outcome='success'
        AND (newer.studio=e.studio OR newer.website=e.website))
      GROUP BY e.studio,e.website,CASE WHEN e.studio IS NULL AND e.website IS NULL THEN e.seq END;
    -- Schedule the newest previously logged release for each still-live target once.
    INSERT OR IGNORE INTO deployment_checks(release, due, kind)
      SELECT MAX(e.seq), 0, 'existing' FROM deployment_events e
      LEFT JOIN studio_sites s ON s.id = e.studio
      WHERE e.outcome = 'success' AND (e.website IS NOT NULL OR e.version = s.live)
      GROUP BY e.studio, e.website;
    CREATE TABLE IF NOT EXISTS studio_history(
      id TEXT NOT NULL REFERENCES studio_sites(id) ON DELETE CASCADE, version INTEGER NOT NULL,
      site TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(id,version)
    );
    CREATE TABLE IF NOT EXISTS studio_members(
      site TEXT NOT NULL REFERENCES studio_sites(id) ON DELETE CASCADE,
      member TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
      access TEXT NOT NULL, PRIMARY KEY(site,member)
    );
    CREATE TABLE IF NOT EXISTS studio_likes(
      site TEXT NOT NULL REFERENCES studio_sites(id) ON DELETE CASCADE,
      actor TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE, PRIMARY KEY(site,actor)
    );
    CREATE TABLE IF NOT EXISTS studio_leads(
      id TEXT PRIMARY KEY, site TEXT NOT NULL REFERENCES studio_sites(id) ON DELETE CASCADE,
      name TEXT NOT NULL, email TEXT NOT NULL, message TEXT NOT NULL, created INTEGER NOT NULL,
      status TEXT DEFAULT 'New', request TEXT NOT NULL, UNIQUE(site, request)
    );
    CREATE TABLE IF NOT EXISTS studio_backups(
      owner TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE, id TEXT NOT NULL, name TEXT NOT NULL,
      version INTEGER NOT NULL, data TEXT NOT NULL, digest TEXT NOT NULL, updated INTEGER NOT NULL,
      PRIMARY KEY(owner,id,version)
    );
    CREATE TABLE IF NOT EXISTS studio_followup(
      customer TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
      status TEXT NOT NULL, updated INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS studio_limits(bucket TEXT PRIMARY KEY, expires INTEGER NOT NULL, hits INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS studio_lead_lookup ON studio_leads(site,created);
    CREATE INDEX IF NOT EXISTS studio_owner ON studio_sites(owner,updated);
    CREATE INDEX IF NOT EXISTS studio_collaboration ON studio_members(member);
  `);
  initialized.add(db);
  return db;
}

export function limit(db: DatabaseSync, bucket: string, max: number, windowMs: number) {
  const now = Date.now();
  db.prepare("DELETE FROM studio_limits WHERE expires <= ?").run(now);
  db.prepare("INSERT INTO studio_limits VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1").run(bucket,now+windowMs);
  if (Number(db.prepare("SELECT hits FROM studio_limits WHERE bucket=?").get(bucket)?.hits) > max)
    throw new Issue("Too many requests. Please try again later.",429);
}

export function atomic<T>(db: DatabaseSync, action: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = action();
    db.exec("COMMIT");
    return result;
  } catch (error) { db.exec("ROLLBACK"); throw error; }
}

export const missing = () => new Issue("This site is unavailable.",404);
const conflict = () => new Issue("A newer version was saved. Keep this copy and review the latest version before replacing it.",409);
type Row = { id: string; owner: string; site: string; version: number; live: number | null; listed: number; access: Role };
const accessible = `SELECT s.*, CASE WHEN s.owner=? THEN 'owner' ELSE m.access END AS access
  FROM studio_sites s LEFT JOIN studio_members m ON s.id=m.site AND m.member=? WHERE (s.owner=? OR m.member IS NOT NULL)`;
function design(row: Row): Design {
  return { id: row.id, role: row.access, version: row.version, live: row.live, site: JSON.parse(row.site), listed: !!row.listed };
}
function allowed(db: DatabaseSync, user: string, id: string, permission: Role) {
  const row = db.prepare(accessible+" AND s.id=?").get(user,user,user,id) as Row | undefined;
  if (!row) throw missing();
  if (row.access !== "owner" && (permission === "owner" || (permission === "editor" && row.access !== "editor")))
    throw new Issue("This action requires additional access.",403);
  return row;
}
export function listSites(db: DatabaseSync, user: string) {
  return (db.prepare(accessible+" ORDER BY s.updated DESC").all(user,user,user) as Row[]).map(design);
}
export function gallery(db: DatabaseSync, user: string) {
  return db.prepare(`SELECT s.id,s.published,COUNT(l.actor) stars,MAX(l.actor=?) liked FROM studio_sites s
    LEFT JOIN studio_likes l ON s.id=l.site WHERE s.listed=1 AND s.live IS NOT NULL
    GROUP BY s.id ORDER BY stars DESC,s.updated DESC LIMIT 60`).all(user).map(row => ({
      id: row.id, stars: row.stars, liked: !!row.liked, site: JSON.parse(String(row.published))
    }));
}
export function usage(db: DatabaseSync,user: string) {
  return db.prepare(`SELECT COUNT(*) versions, COALESCE(SUM(length(CAST(data AS BLOB))),0) bytes,
    (SELECT COUNT(*) FROM studio_sites WHERE owner=?) sites,
    (SELECT COUNT(*) FROM studio_sites WHERE owner=? AND live IS NOT NULL) published
    FROM studio_backups WHERE owner=?`).get(user,user,user);
}
export function adminReport(db: DatabaseSync, filter = "", change?: Record<string,unknown>) {
  if (change) {
    const customer=identifier(change.customer);
    const status=field(change.status);
    if (!["None","Follow up","Resolved"].includes(status)) throw new Issue("Invalid follow-up status.");
    if (!db.prepare("SELECT 1 FROM user WHERE id=?").get(customer)) throw new Issue("Account unavailable.",404);
    db.prepare("INSERT OR REPLACE INTO studio_followup VALUES(?,?,?)").run(customer,status,Date.now());
  }
  return {
    ...db.prepare(`SELECT (SELECT COUNT(*) FROM user) accounts, (SELECT COUNT(*) FROM studio_sites) websites,
      (SELECT COUNT(*) FROM studio_sites WHERE live IS NOT NULL) published, (SELECT COUNT(*) FROM studio_leads) enquiries`).get(),
    customers: db.prepare(`SELECT u.id,u.name, COUNT(s.id) sites, u.createdAt AS joins, COALESCE(f.status,'None') AS status
      FROM user u LEFT JOIN studio_sites s ON s.owner=u.id LEFT JOIN studio_followup f ON f.customer=u.id
      WHERE instr(lower(u.name),lower(?)) > 0
      GROUP BY u.id ORDER BY u.createdAt DESC LIMIT 100`).all(filter.slice(0,80)),
  };
}
export function publicSite(db: DatabaseSync, id: string) {
  const row = db.prepare("SELECT id,published,live FROM studio_sites WHERE live IS NOT NULL AND id=?").get(id);
  return row ? { id: String(row.id), version: Number(row.live), site: readSite(JSON.parse(String(row.published))) } : null;
}
export function updateSite(db: DatabaseSync, user: string, data: Record<string,unknown>, retry?: {
  live: number | null; seq: number; attempts: number; release?: number;
}) {
  return atomic(db, () => {
    const { action } = data;
    const now = Date.now();
    if (action === "create") {
      const key = identifier(data.request);
      const existing = db.prepare("SELECT id FROM studio_sites WHERE owner=? AND request=?").get(user,key);
      if (existing) return design(allowed(db,user,String(existing.id),"owner"));
      const id = randomUUID();
      const site = JSON.stringify(readSite(data.site));
      if (Number(db.prepare("SELECT COUNT(*) count FROM studio_sites WHERE owner=?").get(user)?.count)>=100)
        throw new Issue("Site limit reached.",409);
      db.prepare("INSERT INTO studio_sites(id, owner,version,site,updated,request) VALUES(?,?,1,?,?,?)").run(id,user,site,now,key);
      db.prepare("INSERT INTO studio_history VALUES(?,1,?,?)").run(id,site,now);
      return design(allowed(db,user,id,"owner"));
    }
    const id = identifier(data.id);
    const editing = action === "save" || action === "restore";
    const row = allowed(db,user,id,editing ? "editor" : "owner");
    if (row.version !== data.version) {
      // A lost save response can be safely retried if the requested version is already current.
      if (action==="save" && row.version===Number(data.version)+1 && JSON.stringify(readSite(data.site))===row.site)
        return design(row);
      throw conflict();
    }
    if (editing) {
      const site = action === "save" ? JSON.stringify(readSite(data.site))
        : db.prepare("SELECT site FROM studio_history WHERE id=? AND version=?").get(id,Number(data.restore))?.site;
      if (typeof site !== "string") throw missing();
      if (site === row.site) return design(row);
      db.prepare("UPDATE studio_sites SET site=?,version=version+1,updated=? WHERE id=?").run(site,now,id);
      db.prepare("INSERT INTO studio_history VALUES(?,?,?,?)").run(id,row.version+1,site,now);
    } else if (action === "publish") {
      if (retry) {
        const latest = db.prepare("SELECT MAX(seq) AS seq FROM deployment_events WHERE studio=?").get(id);
        if (row.live !== retry.live || Number(latest?.seq ?? 0) !== retry.seq) throw conflict();
      }
      // Recheck the selected attempt inside the same transaction as publishing.
      if (data.retryOf !== undefined) {
        const latest = db.prepare(`SELECT seq, outcome FROM deployment_events
          WHERE studio = ? ORDER BY seq DESC LIMIT 1`).get(id);
        if (!latest || latest.outcome === "success" || "release-" + latest.seq !== data.retryOf
          || row.live === row.version) throw conflict();
      }
      db.prepare("UPDATE studio_sites SET published=site, live=version, updated=? WHERE id=?").run(now,id);
      const event = db.prepare(`INSERT INTO deployment_events (studio, name, version, outcome, at)
        SELECT id, json_extract(site, '$.name'), version, 'success', ? FROM studio_sites WHERE id = ?`)
        .run(now, id);
      if (retry) {
        retry.release = Number(event.lastInsertRowid);
        if (retry.attempts) db.prepare("UPDATE deployment_checks SET retries=? WHERE release=?").run(retry.attempts, retry.release);
      }
    } else if (action === "unpublish") {
      db.prepare("UPDATE studio_sites SET published=NULL,live=NULL,listed=0,updated=? WHERE id=?").run(now,id);
    } else if (action === "list") {
      if (!row.live && data.listed === true) throw new Issue("Publish before listing.");
      db.prepare("UPDATE studio_sites SET listed=? WHERE id=?").run(data.listed === true ? 1 : 0,id);
    } else throw new Issue("Unknown action.");
    return design(allowed(db,user,id,"viewer"));
  });
}
export function history(db: DatabaseSync, user: string, id: string) {
  allowed(db,user,id,"viewer");
  return db.prepare("SELECT version,created FROM studio_history WHERE id=? ORDER BY version DESC LIMIT 100").all(id);
}
export function like(db: DatabaseSync, user: string, id: string, liked: boolean) {
  if (!db.prepare("SELECT 1 FROM studio_sites WHERE id=? AND listed=1 AND live IS NOT NULL").get(id)) throw missing();
  db.prepare(liked ? "INSERT OR IGNORE INTO studio_likes VALUES(?,?)":"DELETE FROM studio_likes WHERE site=? AND actor=?").run(id,user);
}
export function team(db: DatabaseSync, user: string, id: string, data?: Record<string,unknown>) {
  allowed(db,user,id,"owner");
  if (data) {
    const email = field(data.email,254,"email").toLowerCase();
    const member = db.prepare("SELECT id FROM user WHERE lower(email)=? AND (emailVerified=1 OR ?=1)").get(email,data.access==="remove"?1:0);
    if (!member || member.id===user) throw new Issue("Enter a different verified UseByDev account.");
    if (data.access==="remove") db.prepare("DELETE FROM studio_members WHERE site=? AND member=?").run(id,member.id);
    else if (data.access==="editor" || data.access==="viewer")
      db.prepare("INSERT OR REPLACE INTO studio_members VALUES(?,?,?)").run(id,member.id,data.access);
    else throw new Issue("Choose editor or viewer.");
  }
  return db.prepare("SELECT u.email,m.access FROM studio_members m JOIN user u ON u.id=m.member WHERE m.site=? ORDER BY u.email").all(id);
}
export function newLead(db: DatabaseSync, id: string, data: Record<string,unknown>) {
  const site = db.prepare("SELECT s.id FROM studio_sites s JOIN user u ON s.owner=u.id WHERE s.id=? AND s.live IS NOT NULL AND u.emailVerified=1").get(id);
  if (!site) throw missing();
  const request = identifier(data.request);
  const email = field(data.email,254,"email");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || data.company) throw new Issue("Please check your email.");
  const name = field(data.name,100,"name");
  const message = field(data.message,2000,"message");
  if (db.prepare("SELECT 1 FROM studio_leads WHERE request=? AND site=?").get(request,id)) return null;
  limit(db,"leads:"+id,60,60000);
  const key = randomUUID();
  const result = db.prepare("INSERT OR IGNORE INTO studio_leads(id, site, name, email, message, created,request) VALUES(?,?,?,?,?,?,?)")
    .run(key,id,name,email,message,Date.now(),request);
  return !!result.changes;
}
export function leads(db: DatabaseSync,user: string,id: string,data?: Record<string,unknown>) {
  allowed(db,user,id,"owner");
  if (data) {
    const key = identifier(data.lead);
    const status = field(data.status);
    if (!["New","Contacted","Closed"].includes(status)) throw new Issue("Invalid status.");
    db.prepare("UPDATE studio_leads SET status=? WHERE site=? AND id=?").run(status,id,key);
  }
  return db.prepare("SELECT id,name,email,message,created,status FROM studio_leads WHERE site=? ORDER BY created DESC LIMIT 200").all(id);
}

export function listBackups(db: DatabaseSync, owner: string) {
  return db.prepare(`SELECT id, name, version,updated,digest FROM studio_backups b WHERE owner=?
    AND version=(SELECT MAX(version) FROM studio_backups WHERE owner=b.owner AND id=b.id) ORDER BY updated DESC`).all(owner);
}
export function backupHistory(db: DatabaseSync, owner: string, id: string) {
  return db.prepare("SELECT id,name,version,updated,digest FROM studio_backups WHERE owner=? AND id=? ORDER BY version DESC").all(owner,id);
}
export function getBackup(db: DatabaseSync, owner: string, id: string, version: number) {
  const row=db.prepare("SELECT data FROM studio_backups WHERE owner=? AND id=? AND version=?").get(owner,id,version);
  if (!row) throw new Issue("Backup unavailable.",404);
  return JSON.parse(String(row.data));
}
export function backup(db: DatabaseSync, owner: string, input: Record<string,unknown>) {
  const data = record(input.data);
  const project = record(data.project);
  const id = identifier(project.id);
  const name = field(project.name,300,"project name");
  if (typeof project.prompt!=="string" || !["web","native","ios","android","desktop"].includes(String(project.target))
    || typeof data.draft!=="string" || data.draft.length > 4000) throw new Issue("Invalid backup.");
  const json=JSON.stringify({ project, draft:data.draft });
  if (Buffer.byteLength(json)>6*1024*1024) throw new Issue("This project exceeds the 6 MB backup limit.",413);
  const digest=createHash("sha256").update(json).digest("hex");
  return atomic(db,()=>{
    const old=db.prepare("SELECT version,digest,updated FROM studio_backups WHERE owner=? AND id=? ORDER BY version DESC LIMIT 1").get(owner,id);
    if (old?.digest===digest) return {id,name,...old};
    if ((old?.version ?? 0)!==input.version) throw conflict();
    const version=Number(old?.version || 0)+1;
    const updated=Date.now();
    db.prepare("INSERT INTO studio_backups VALUES(?,?,?,?,?,?,?)").run(owner,id,name,version,json,digest,updated);
    db.prepare("DELETE FROM studio_backups WHERE owner=? AND id=? AND version<=?").run(owner,id,version-20);
    const total=db.prepare("SELECT SUM(length(CAST(data AS BLOB))) AS bytes FROM studio_backups WHERE owner=?").get(owner);
    if (Number(total?.bytes)>100*1024*1024) throw new Issue("Backup quota reached. Your local project is unchanged.",413);
    return {id,name,version,digest,updated};
  });
}
