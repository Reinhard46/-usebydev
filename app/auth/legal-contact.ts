import type { DatabaseSync } from "node:sqlite";
import { APIError, createAuthEndpoint, sensitiveSessionMiddleware } from "better-auth/api";
import { platformOwnerRole } from "./platform-role";
import { readContact } from "../settings/legal-contact-data";

export function initialiseContacts(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS usebydev_legal_contact (
      requestId TEXT PRIMARY KEY,
      email TEXT,
      message TEXT,
      topic TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      handledAt TEXT
    );
    CREATE INDEX IF NOT EXISTS legal_contact_date ON usebydev_legal_contact(handledAt, createdAt);
  `);
  db.exec("BEGIN IMMEDIATE");
  try {
    const columns = db.prepare("PRAGMA table_info(usebydev_legal_contact)").all();
    if (!columns.some(column => column.name === "message")) {
      db.exec("ALTER TABLE usebydev_legal_contact ADD COLUMN message TEXT");
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function contactEndpoints(db: DatabaseSync) {
  function requireTeam(account: string, expected?: string | null) {
    if (!account || expected !== account ||
      db.prepare("SELECT platformRole FROM user WHERE id = ?").get(account)?.platformRole !== platformOwnerRole)
      throw new APIError("FORBIDDEN", { message: "Check your account." });
  }
  return {
    // Guest input never grants account access or generates an outbound message.
    requestLegalContact: createAuthEndpoint("/workspace-legal/contact", { method: "POST" }, async (ctx) => {
      ctx.setHeader("Cache-Control", "no-store");
      const request = readContact(ctx.body);
      if (!request || ctx.headers?.get("x-contact-form") !== "legal") throw new APIError("BAD_REQUEST", { message: "Check your request." });
      const { requestId, email, topic, message } = request;
      const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const now = new Date().toISOString();
      const inserted = db.prepare(`
        INSERT INTO usebydev_legal_contact (requestId, email, topic, message, createdAt)
        SELECT ?, ?, ?, ?, ? WHERE (SELECT count(*) FROM usebydev_legal_contact WHERE createdAt >= ?) < 120
        ON CONFLICT(requestId) DO NOTHING
      `).run(requestId, email, topic, message ?? null, now, since);
      if (!inserted.changes && !db.prepare("SELECT 1 FROM usebydev_legal_contact WHERE requestId = ?").get(requestId))
        throw new APIError("TOO_MANY_REQUESTS", { message: "Please retry later." });
      return ctx.json({ received: true });
    }),
    listLegalContacts: createAuthEndpoint("/workspace-legal/inbox", {
      method: "GET", use: [sensitiveSessionMiddleware],
    }, async (ctx) => {
      ctx.setHeader("Cache-Control", "private, no-store");
      const account = ctx.context.session.user.id;
      requireTeam(account, ctx.headers?.get("x-legal-account"));
      const rows = db.prepare(`
        SELECT requestId, email, topic, message, createdAt FROM usebydev_legal_contact
        WHERE handledAt IS NULL ORDER BY createdAt, requestId LIMIT 31
      `).all();
      return ctx.json({ account, items: rows.slice(0, 30), more: rows.length > 30 });
    }),
    handleLegalContact: createAuthEndpoint("/workspace-legal/handled", {
      method: "POST", use: [sensitiveSessionMiddleware],
    }, async (ctx) => {
      ctx.setHeader("Cache-Control", "private, no-store");
      const account = ctx.context.session.user.id;
      requireTeam(account, ctx.headers?.get("x-legal-account"));
      if (typeof ctx.body?.requestId !== "string") throw new APIError("BAD_REQUEST");
      db.prepare(`
        UPDATE usebydev_legal_contact SET handledAt = ?, email = NULL, message = NULL WHERE requestId = ? AND handledAt IS NULL
      `).run(new Date().toISOString(), ctx.body.requestId);
      return ctx.json({ account, handled: true });
    }),
  };
}
