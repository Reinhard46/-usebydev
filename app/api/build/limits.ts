import type { DatabaseSync } from "node:sqlite";

export const dailyLimit = 20;
export const platformLimit = 200;

// One atomic statement reserves an attempt before calling the provider, even across workers.
export function takeBuild(db: DatabaseSync, user: string, now = Date.now()) {
  const day = Math.floor(now / 86_400_000);
  ensureUsage(db);
  db.prepare("DELETE FROM build_requests WHERE day < ?").run(day);
  const result = db.prepare(`INSERT INTO build_requests(day, actor, attempts)
    SELECT ?, ?, 1 WHERE (SELECT COALESCE(SUM(attempts),0) FROM build_requests WHERE day=?) < ?
    ON CONFLICT(day, actor) DO UPDATE SET attempts=attempts+1 WHERE attempts < ?
    RETURNING attempts`).get(day, user, day, platformLimit, dailyLimit);
  return result ? dailyLimit - Number(result.attempts) : null;
}

function ensureUsage(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS build_requests (
    day INTEGER NOT NULL, actor TEXT NOT NULL, attempts INTEGER NOT NULL,
    PRIMARY KEY(day, actor)
  )`);
}

// Read the same UTC window and reservations that guard provider calls.
export function buildUsage(db: DatabaseSync, user: string, now = Date.now()) {
  ensureUsage(db);
  const day = Math.floor(now / 86_400_000);
  const counts = db.prepare(
    "SELECT COALESCE(SUM(CASE WHEN actor = ? THEN attempts ELSE 0 END), 0) AS used, COALESCE(SUM(attempts), 0) AS total FROM build_requests WHERE day = ?"
  ).get(user, day)!;
  const used = Number(counts.used);
  return {
    limit: dailyLimit,
    used,
    remaining: Math.max(0, dailyLimit - used),
    platformFull: Number(counts.total) >= platformLimit,
    resetsAt: (day + 1) * 86_400_000,
  };
}
