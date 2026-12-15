import type { DatabaseSync } from "node:sqlite";

export type SessionDevice = {
  id: string;
  createdAt: string;
  updatedAt?: string;
  expiresAt?: string;
  userAgent?: string | null;
  ipAddress?: string | null;
};

export type SessionHistoryEntry = SessionDevice & {
  status: "revoked" | "expired" | "signed_out" | "ended";
  endedAt: string;
};

export type SessionOverview = {
  devices: SessionDevice[];
  history: SessionHistoryEntry[];
  historyCounts: Record<SessionHistoryEntry["status"], number>;
  nextOffset: number | null;
  currentId: string;
  durationDays: number;
};

export function initialiseSessionHistory(database: DatabaseSync) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS usebydev_session_history (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      expiresAt TEXT NOT NULL,
      userAgent TEXT,
      ipAddress TEXT,
      status TEXT NOT NULL CHECK (status IN ('revoked', 'expired')),
      endedAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS usebydev_session_history_user
      ON usebydev_session_history(userId, endedAt);
    CREATE TRIGGER IF NOT EXISTS usebydev_archive_session
      AFTER DELETE ON session
      WHEN EXISTS (SELECT 1 FROM "user" WHERE id = OLD.userId)
      BEGIN
        INSERT INTO usebydev_session_history
          (id, userId, createdAt, updatedAt, expiresAt, userAgent, ipAddress, status, endedAt)
        VALUES (
          OLD.id, OLD.userId, OLD.createdAt, OLD.updatedAt, OLD.expiresAt, OLD.userAgent, OLD.ipAddress,
          CASE WHEN julianday(OLD.expiresAt) <= julianday('now') THEN 'expired' ELSE 'revoked' END,
          CASE WHEN julianday(OLD.expiresAt) <= julianday('now') THEN OLD.expiresAt
            ELSE strftime('%Y-%m-%dT%H:%M:%fZ', 'now') END
        );
      END;
  `);
  // The old CHECK constraint combined manual logout and revocation. Preserve the
  // original rows, including ambiguous ones, without rebuilding the table.
  const columns = database.prepare("PRAGMA table_info(usebydev_session_history)").all();
  if (!columns.some(column => column.name === "endReason")) {
    database.exec("ALTER TABLE usebydev_session_history ADD COLUMN endReason TEXT");
  }
}

export function recordSessionEnd(database: DatabaseSync, userId: string, id: string, reason: "signed_out" | "revoked") {
  database.prepare(`
    UPDATE usebydev_session_history SET endReason = ?
    WHERE userId = ? AND id = ? AND status != 'expired' AND endReason IS NULL
  `).run(reason, userId, id);
}

// Keep the eligibility check, delete and archive annotation in one SQLite write.
// Another tab can end a session while its confirmation is open.
export function revokeActiveSessions(database: DatabaseSync, userId: string, currentId: string, targetId?: string) {
  database.exec("BEGIN IMMEDIATE");
  try {
    const removed = database.prepare(`
      DELETE FROM session WHERE userId = ? AND id <> ? AND (? IS NULL OR id = ?)
        AND julianday(expiresAt) > julianday('now')
      RETURNING id
    `).all(userId, currentId, targetId ?? null, targetId ?? null);
    for (const row of removed) recordSessionEnd(database, userId, String(row.id), "revoked");
    database.exec("COMMIT");
    return removed.length;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

const historyRows = `
  SELECT id, createdAt, updatedAt, expiresAt, userAgent, ipAddress,
    CASE WHEN status = 'expired' THEN 'expired' ELSE coalesce(endReason, 'ended') END AS status, endedAt
  FROM usebydev_session_history WHERE userId = ?
  UNION ALL
  SELECT id, createdAt, updatedAt, expiresAt, userAgent, ipAddress, 'expired', expiresAt
  FROM session WHERE userId = ? AND julianday(expiresAt) <= julianday('now')
`;

// Privacy exports intentionally include every entry.
export function listSessionHistory(database: DatabaseSync, userId: string) {
  return database.prepare(historyRows + " ORDER BY endedAt DESC, id").all(userId, userId) as SessionHistoryEntry[];
}

export function sessionHistoryPage(database: DatabaseSync, userId: string, offset = 0) {
  const limit = 20;
  const historyCounts: SessionOverview["historyCounts"] = { revoked: 0, signed_out: 0, expired: 0, ended: 0 };
  const groups = database.prepare(`SELECT status, count(*) AS total FROM (${historyRows}) GROUP BY status`)
    .all(userId, userId);
  for (const row of groups) historyCounts[row.status as SessionHistoryEntry["status"]] = Number(row.total);
  const history = database.prepare(historyRows + " ORDER BY endedAt DESC, id LIMIT ? OFFSET ?")
    .all(userId, userId, limit + 1, offset) as SessionHistoryEntry[];
  const nextOffset = history.length > limit ? offset + limit : null;
  return { history: history.slice(0, limit), historyCounts, nextOffset };
}

export function clearSessionHistory(database: DatabaseSync, userId: string) {
  database.exec("BEGIN IMMEDIATE");
  try {
    database.prepare("DELETE FROM session WHERE userId = ? AND julianday(expiresAt) <= julianday('now')").run(userId);
    database.prepare("DELETE FROM usebydev_session_history WHERE userId = ?").run(userId);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}
