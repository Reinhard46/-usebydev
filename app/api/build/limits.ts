import type { DatabaseSync } from "node:sqlite";

const dayMs = 86_400_000;
export const dailyLimit = 20;
const configured = Number(process.env.BUILD_PLATFORM_DAILY_LIMIT);
export const platformLimit = Number.isSafeInteger(configured) && configured > 0 ? configured : 200;

// Keep all provider attempts in the shared budget, including failed and cancelled calls.
// Released holds offset only the corresponding customer's daily allowance. Older
// build_requests rows have no holds and remain fully counted.
function ensureUsage(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS build_requests (
    day INTEGER NOT NULL, actor TEXT NOT NULL, attempts INTEGER NOT NULL,
    PRIMARY KEY(day, actor)
  );
  CREATE TABLE IF NOT EXISTS build_holds (
    id TEXT PRIMARY KEY, day INTEGER NOT NULL, actor TEXT NOT NULL, expires INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS build_holds_actor ON build_holds(day, actor, expires)`);
}

export function buildUsage(db: DatabaseSync, user: string, now = Date.now()) {
  ensureUsage(db);
  const day = Math.floor(now / dayMs);
  const counts = db.prepare(`SELECT
    COALESCE(SUM(CASE WHEN actor = ? THEN attempts ELSE 0 END), 0) -
      (SELECT COUNT(*) FROM build_holds WHERE day = ? AND actor = ? AND expires <= ?) AS used,
    COALESCE(SUM(attempts), 0) AS total FROM build_requests WHERE day = ?`
  ).get(user, day, user, now, day)!;
  const used = Math.max(0, Number(counts.used));
  return {
    limit: dailyLimit, used, remaining: Math.max(0, dailyLimit - used),
    platformFull: Number(counts.total) >= platformLimit,
    resetsAt: (day + 1) * dayMs,
  };
}

export function takeBuild(db: DatabaseSync, user: string, now = Date.now(), hold?: string) {
  const day = Math.floor(now / dayMs);
  db.exec("BEGIN IMMEDIATE");
  try {
    const usage = buildUsage(db, user, now);
    if (!usage.remaining || usage.platformFull) {
      db.exec("ROLLBACK");
      return null;
    }
    db.prepare("DELETE FROM build_requests WHERE day < ?").run(day);
    db.prepare("DELETE FROM build_holds WHERE day < ?").run(day);
    db.prepare(`INSERT INTO build_requests(day, actor, attempts) VALUES(?, ?, 1)
      ON CONFLICT(day, actor) DO UPDATE SET attempts=attempts+1`).run(day,user);
    // Covers the provider timeout, also recovers automatically after a worker crash.
    if (hold) db.prepare("INSERT INTO build_holds VALUES (?,?,?,?)")
      .run(hold,day,user,now + 180_000);
    db.exec("COMMIT");
    return usage.remaining - 1;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function settleBuild(db: DatabaseSync, hold: string, success: boolean, now = Date.now()) {
  const sql = success ? "DELETE FROM build_holds" : "UPDATE build_holds SET expires=0";
  db.prepare(sql + " WHERE id=? AND expires>?").run(hold, now);
}
