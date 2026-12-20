import type { DatabaseSync } from "node:sqlite";

export const dailyLimit = 20;
export const platformLimit = 200;

// One atomic statement reserves an attempt before calling the provider, even across workers.
export function takeBuild(db: DatabaseSync, user: string, now = Date.now()) {
  const day = Math.floor(now / 86_400_000);
  db.exec(`CREATE TABLE IF NOT EXISTS build_requests (
    day INTEGER NOT NULL, actor TEXT NOT NULL, attempts INTEGER NOT NULL,
    PRIMARY KEY(day, actor)
  )`);
  db.prepare("DELETE FROM build_requests WHERE day < ?").run(day);
  const result = db.prepare(`INSERT INTO build_requests(day, actor, attempts)
    SELECT ?, ?, 1 WHERE (SELECT COALESCE(SUM(attempts),0) FROM build_requests WHERE day=?) < ?
    ON CONFLICT(day, actor) DO UPDATE SET attempts=attempts+1 WHERE attempts < ?
    RETURNING attempts`).get(day, user, day, platformLimit, dailyLimit);
  return result ? dailyLimit - Number(result.attempts) : null;
}
