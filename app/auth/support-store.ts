import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { SupportTicket, SupportProject, SupportMessage, SupportThread, SupportInbox } from "../settings/support-data";

const pageSize = 20;
type TicketRow = Omit<SupportTicket, "project"> & {
  userId: string; projectId: string | null; projectName: string | null;
};
const ticketsFrom = `FROM usebydev_support_ticket t
  LEFT JOIN usebydev_support_resolution r ON t.id = r.ticketId`;

export class SupportError extends Error {
  status: "FORBIDDEN" | "NOT_FOUND" | "CONFLICT";
  constructor(status: SupportError["status"], message: string) {
    super(message);
    this.status = status;
  }
}

export function matchesAccount(userId: string, expected: unknown) {
  return Boolean(userId) && expected === userId;
}

export function initializeSupportTables(database: DatabaseSync) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS usebydev_support_ticket (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      projectId TEXT,
      projectName TEXT,
      waitingOn TEXT NOT NULL CHECK (waitingOn IN ('team', 'customer')),
      updatedAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS usebydev_support_ticket_user_time ON usebydev_support_ticket(userId, updatedAt DESC);
    CREATE TABLE IF NOT EXISTS usebydev_support_message (
      id INTEGER PRIMARY KEY,
      ticketId TEXT NOT NULL REFERENCES usebydev_support_ticket(id) ON DELETE CASCADE,
      requestId TEXT NOT NULL,
      author TEXT NOT NULL CHECK (author IN ('customer', 'team')),
      body TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      UNIQUE (ticketId, requestId)
    );
    CREATE INDEX IF NOT EXISTS usebydev_support_message_thread ON usebydev_support_message(ticketId, id);
    CREATE TABLE IF NOT EXISTS usebydev_support_resolution (
      ticketId TEXT PRIMARY KEY REFERENCES usebydev_support_ticket(id) ON DELETE CASCADE,
      resolvedAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS usebydev_support_updated ON usebydev_support_ticket(updatedAt DESC, id DESC);
    CREATE INDEX IF NOT EXISTS usebydev_support_author_time ON usebydev_support_message(author, createdAt DESC, id DESC);
  `);
}

function ticketView(row: TicketRow): SupportTicket {
  const { id, subject, waitingOn, updatedAt, resolvedAt, projectId, projectName } = row;
  return { id, subject, waitingOn, updatedAt, resolvedAt, project: projectId && projectName ? { id: projectId, name: projectName } : null };
}

function offset(value: string | null, max = Number.MAX_SAFE_INTEGER) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 && n <= max ? n : 0;
}

export function supportStore(database: DatabaseSync, ownerRole: string) {
  function owner(userId: string) {
    return database.prepare("SELECT platformRole FROM user WHERE id = ?").get(userId)?.platformRole === ownerRole;
  }

  function find(userId: string, id: string, asTeam: boolean) {
    if (asTeam && !owner(userId)) throw new SupportError("FORBIDDEN", "Support access changed. Refresh your account.");
    const row = database.prepare(`SELECT t.*, r.resolvedAt ${ticketsFrom} WHERE t.id = ? AND (t.userId = ? OR ? = 1)`)
      .get(id, userId, Number(asTeam)) as TicketRow | undefined;
    if (!row) throw new SupportError("NOT_FOUND", "This ticket is unavailable.");
    return row;
  }

  function inbox(userId: string, query: URLSearchParams, previous?: string | null) {
    const page = offset(query.get("page"), 1000000);
    const teamPage = offset(query.get("teamPage"), 1000000);
    const rows = database.prepare(`SELECT t.*, r.resolvedAt ${ticketsFrom} WHERE t.userId = ?
      ORDER BY t.updatedAt DESC, t.id DESC LIMIT ? OFFSET ?`).all(userId, pageSize + 1, page * pageSize) as TicketRow[];
    const result: SupportInbox = { accountId: userId, tickets: rows.slice(0, pageSize).map(ticketView), more: rows.length > pageSize };
    if (owner(userId)) {
      const filter = query.get("filter");
      const condition = filter === "resolved" ? "r.resolvedAt IS NOT NULL"
        : filter === "team" ? "r.resolvedAt IS NULL AND t.waitingOn = 'team'"
        : filter === "customer" ? "r.resolvedAt IS NULL AND t.waitingOn = 'customer'" : "1";
      const team = database.prepare(`SELECT t.*, r.resolvedAt, u.email AS requester ${ticketsFrom}
        JOIN user u ON u.id = t.userId WHERE ${condition}
        ORDER BY r.resolvedAt IS NULL DESC, t.waitingOn = 'team' DESC, t.updatedAt DESC, t.id DESC
        LIMIT ? OFFSET ?`).all(pageSize + 1, teamPage * pageSize) as (TicketRow & { requester: string })[];
      result.teamTickets = team.slice(0, pageSize).map(row => ({ ...ticketView(row), requester: row.requester }));
      result.teamMore = team.length > pageSize;
    }
    const version = createHash("sha256").update(JSON.stringify(result)).digest("hex");
    return previous === version ? { accountId: userId, unchanged: true } : { ...result, version };
  }

  function thread(userId: string, id: string, query = new URLSearchParams()): SupportThread {
    const canManage = owner(userId);
    if (query.get("team") === "1" && !canManage) throw new SupportError("FORBIDDEN", "Support access changed.");
    const row = find(userId, id, canManage);
    const asTeam = row.userId !== userId || query.get("team") === "1";
    const before = offset(query.get("before"));
    const after = before ? 0 : offset(query.get("after"));
    const rows = database.prepare(`SELECT id, author, body, createdAt FROM usebydev_support_message
      WHERE ticketId = ? AND id ${before ? "<" : ">"} ? ORDER BY id ${after ? "ASC" : "DESC"} LIMIT ?`)
      .all(id, before || after, pageSize + 1) as SupportMessage[];
    const messages = rows.slice(0, pageSize);
    if (!after) messages.reverse();
    return { accountId: userId, ticket: ticketView(row), asTeam, messages,
      older: !after && rows.length > pageSize, newer: !!after && rows.length > pageSize };
  }

  function write<T>(operation: () => T) {
    database.exec("BEGIN IMMEDIATE");
    try {
      const result = operation();
      database.exec("COMMIT");
      return result;
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }

  function create(userId: string, id: string, subject: string, message: string, project: SupportProject | null) {
    return write(() => {
      const now = new Date().toISOString();
      const result = database.prepare(`INSERT INTO usebydev_support_ticket
        (id, userId, subject, projectId, projectName, waitingOn, updatedAt)
        VALUES (?, ?, ?, ?, ?, 'team', ?) ON CONFLICT(id) DO NOTHING`)
        .run(id, userId, subject, project?.id ?? null, project?.name ?? null, now);
      let changed = false;
      if (result.changes) {
        database.prepare(`INSERT INTO usebydev_support_message (ticketId, requestId, author, body, createdAt)
          VALUES (?, ?, 'customer', ?, ?)`).run(id, id, message, now);
      } else {
        const existing = find(userId, id, false);
        const first = database.prepare("SELECT body FROM usebydev_support_message WHERE ticketId = ? AND requestId = ?").get(id, id);
        changed = first?.body !== message || existing.subject !== subject || existing.projectId !== (project?.id ?? null)
          || existing.projectName !== (project?.name ?? null);
      }
      return { ...thread(userId, id), previousSubmission: changed };
    });
  }

  function reply(userId: string, id: string, asTeam: boolean, requestId: string, message: string) {
    return write(() => {
      const ticket = find(userId, id, asTeam);
      const author = asTeam ? "team" : "customer";
      const prior = database.prepare("SELECT body, author FROM usebydev_support_message WHERE ticketId = ? AND requestId = ?").get(id, requestId);
      if (!prior) {
        if (ticket.resolvedAt) throw new SupportError("CONFLICT", "Reopen this ticket before replying.");
        const now = new Date().toISOString();
        database.prepare(`INSERT INTO usebydev_support_message (ticketId, requestId, author, body, createdAt)
          VALUES (?, ?, ?, ?, ?)`).run(id, requestId, author, message, now);
        database.prepare("UPDATE usebydev_support_ticket SET waitingOn = ?, updatedAt = ? WHERE id = ?")
          .run(asTeam ? "customer" : "team", now, id);
      }
      const saved = thread(userId, id, new URLSearchParams({ team: asTeam ? "1" : "0" }));
      return { ...saved, previousSubmission: !!prior && (prior.body !== message || prior.author !== author) };
    });
  }

  function resolve(userId: string, id: string, asTeam: boolean, resolved: boolean) {
    return write(() => {
      const current = find(userId, id, asTeam);
      if (!!current.resolvedAt !== resolved) {
        const now = new Date().toISOString();
        if (resolved) database.prepare("INSERT INTO usebydev_support_resolution (ticketId, resolvedAt) VALUES (?, ?)").run(id, now);
        else database.prepare("DELETE FROM usebydev_support_resolution WHERE ticketId = ?").run(id);
        database.prepare("UPDATE usebydev_support_ticket SET updatedAt = ?, waitingOn = ? WHERE id = ?")
          .run(now, resolved ? current.waitingOn : asTeam ? "customer" : "team", id);
      }
      return thread(userId, id, new URLSearchParams({ team: asTeam ? "1" : "0" }));
    });
  }
  return { inbox, thread, create, reply, resolve };
}
