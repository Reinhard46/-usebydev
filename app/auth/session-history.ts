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
  status: "revoked" | "expired";
  endedAt: string;
};

export type SessionOverview = {
  devices: SessionDevice[];
  history: SessionHistoryEntry[];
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
}

export function listSessionHistory(database: DatabaseSync, userId: string) {
  return database.prepare(`
    SELECT id, createdAt, updatedAt, expiresAt, userAgent, ipAddress, status, endedAt
    FROM usebydev_session_history WHERE userId = ?
    UNION ALL
    SELECT id, createdAt, updatedAt, expiresAt, userAgent, ipAddress, 'expired', expiresAt
    FROM session WHERE userId = ? AND julianday(expiresAt) <= julianday('now')
    ORDER BY endedAt DESC, id
  `).all(userId, userId) as SessionHistoryEntry[];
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
