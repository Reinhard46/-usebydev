import type { DatabaseSync } from "node:sqlite";
import { APIError, createAuthEndpoint, sensitiveSessionMiddleware } from "better-auth/api";
import type { BetterAuthPlugin } from "better-auth";
import { supportMessageLimit, supportProjectIdLimit, supportProjectNameLimit, supportSubjectLimit, supportTicketIdPattern } from "../settings/support-data";
import type { SupportMessage, SupportProject, SupportTicket, SupportThread, TeamSupportTicket } from "../settings/support-data";
import { platformOwnerRole } from "./platform-role";

type TicketRow = Omit<SupportTicket, "project"> & { userId: string; projectId: string | null; projectName: string | null };

export function initialiseSupport(database: DatabaseSync) {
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
  `);
}

function supportTicket(row: TicketRow): SupportTicket {
  const { id, subject, projectId, projectName, waitingOn, updatedAt } = row;
  return { id, subject, waitingOn, updatedAt, project: projectId && projectName ? { id: projectId, name: projectName } : null };
}

function requiredText(value: unknown, limit: number, message: string) {
  if (typeof value !== "string" || !value.trim() || value.length > limit) throw new APIError("BAD_REQUEST", { message });
  return value.trim();
}

function readProject(value: unknown): SupportProject | null {
  if (value == null) return null;
  if (typeof value !== "object" || Array.isArray(value)) throw new APIError("BAD_REQUEST", { message: "Choose a valid related project." });
  const { id, name } = value as Partial<Record<keyof SupportProject, unknown>>;
  const message = "Choose a valid related project.";
  return { id: requiredText(id, supportProjectIdLimit, message), name: requiredText(name, supportProjectNameLimit, message) };
}

function readRequestId(value: unknown) {
  if (typeof value !== "string" || !supportTicketIdPattern.test(value)) {
    throw new APIError("BAD_REQUEST", { message: "Try submitting the form again." });
  }
  return value.toLowerCase();
}

function writeSupport(database: DatabaseSync, write: () => void) {
  database.exec("BEGIN IMMEDIATE");
  try {
    write();
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export function accountSupport(database: DatabaseSync) {
  function isPlatformOwner(userId: string) {
    return database.prepare('SELECT platformRole FROM "user" WHERE id = ?').get(userId)?.platformRole === platformOwnerRole;
  }

  function findTicket(id: string, userId: string, canManage: boolean): TicketRow {
    if (!supportTicketIdPattern.test(id)) throw new APIError("NOT_FOUND", { message: "That support ticket isn’t available." });
    const ticket = database.prepare(`
      SELECT * FROM usebydev_support_ticket WHERE id = ? AND (userId = ? OR ? = 1)
    `).get(id, userId, Number(canManage)) as TicketRow | undefined;
    if (!ticket) throw new APIError("NOT_FOUND", { message: "That support ticket isn’t available." });
    return ticket;
  }

  function readThread(ticket: TicketRow): SupportThread {
    const messages = database.prepare(`
      SELECT id, author, body, createdAt FROM usebydev_support_message WHERE ticketId = ? ORDER BY id
    `).all(ticket.id) as SupportMessage[];
    return { ticket: supportTicket(ticket), messages };
  }

  function addMessage(ticketId: string, requestId: string, body: string, author: SupportMessage["author"], createdAt: string) {
    return database.prepare(`
      INSERT INTO usebydev_support_message (ticketId, requestId, author, body, createdAt) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (ticketId, requestId) DO NOTHING
    `).run(ticketId, requestId, author, body, createdAt).changes;
  }

  return {
    id: "usebydev-support",
    endpoints: {
      workspaceSupport: createAuthEndpoint("/workspace-support", {
        method: "GET", use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        const userId = ctx.context.session.user.id;
        const own = database.prepare("SELECT * FROM usebydev_support_ticket WHERE userId = ? ORDER BY updatedAt DESC, id DESC")
          .all(userId) as TicketRow[];
        const team = isPlatformOwner(userId) ? database.prepare(`
          SELECT ticket.*, user.email AS requester
          FROM usebydev_support_ticket AS ticket JOIN "user" AS user ON user.id = ticket.userId
          ORDER BY ticket.waitingOn = 'team' DESC, ticket.updatedAt DESC, ticket.id DESC
        `).all() as (TicketRow & { requester: string })[] : undefined;
        const teamTickets: TeamSupportTicket[] | undefined = team?.map((row) => ({ ...supportTicket(row), requester: row.requester }));
        ctx.setHeader("Cache-Control", "no-store");
        return ctx.json({ tickets: own.map(supportTicket), teamTickets });
      }),
      workspaceSupportCreate: createAuthEndpoint("/workspace-support/create", {
        method: "POST", use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        const userId = ctx.context.session.user.id;
        const { requestId, subject, message, project } = (ctx.body ?? {}) as Record<string, unknown>;
        const id = readRequestId(requestId);
        const topic = requiredText(subject, supportSubjectLimit, `Enter a subject of up to ${supportSubjectLimit} characters.`);
        const body = requiredText(message, supportMessageLimit, `Enter a message of up to ${supportMessageLimit} characters.`);
        const related = readProject(project);
        writeSupport(database, () => {
          const now = new Date().toISOString();
          const result = database.prepare(`
            INSERT INTO usebydev_support_ticket (id, userId, subject, projectId, projectName, waitingOn, updatedAt)
            VALUES (?, ?, ?, ?, ?, 'team', ?) ON CONFLICT (id) DO NOTHING
          `).run(id, userId, topic, related?.id ?? null, related?.name ?? null, now);
          if (result.changes) addMessage(id, id, body, "customer", now);
        });
        ctx.setHeader("Cache-Control", "no-store");
        return ctx.json(readThread(findTicket(id, userId, false)));
      }),
      workspaceSupportThread: createAuthEndpoint("/workspace-support/:id", {
        method: "GET", use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        const userId = ctx.context.session.user.id;
        const ticket = findTicket(ctx.params.id, userId, isPlatformOwner(userId));
        ctx.setHeader("Cache-Control", "no-store");
        return ctx.json(readThread(ticket));
      }),
      workspaceSupportReply: createAuthEndpoint("/workspace-support/:id/reply", {
        method: "POST", use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        const userId = ctx.context.session.user.id;
        const { requestId, message, asTeam } = (ctx.body ?? {}) as Record<string, unknown>;
        const canManage = asTeam === true && isPlatformOwner(userId);
        if (asTeam === true && !canManage) throw new APIError("FORBIDDEN", { message: "Only the platform owner can reply as Support." });
        const ticket = findTicket(ctx.params.id, userId, canManage);
        const id = readRequestId(requestId);
        const body = requiredText(message, supportMessageLimit, `Enter a reply of up to ${supportMessageLimit} characters.`);
        writeSupport(database, () => {
          const now = new Date().toISOString();
          if (addMessage(ticket.id, id, body, canManage ? "team" : "customer", now)) {
            database.prepare("UPDATE usebydev_support_ticket SET waitingOn = ?, updatedAt = ? WHERE id = ?")
              .run(canManage ? "customer" : "team", now, ticket.id);
          }
        });
        ctx.setHeader("Cache-Control", "no-store");
        return ctx.json(readThread(findTicket(ticket.id, userId, canManage)));
      }),
    },
  } satisfies BetterAuthPlugin;
}
