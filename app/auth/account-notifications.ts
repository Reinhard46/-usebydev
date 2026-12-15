import type { DatabaseSync } from "node:sqlite";
import { APIError, createAuthEndpoint, sensitiveSessionMiddleware } from "better-auth/api";
import type { BetterAuthPlugin } from "better-auth";
import { notificationPreferences, validNotificationPreference } from "../settings/notification-preferences";
import type { NoticeTopic, WorkspaceNotice } from "../settings/notification-preferences";

const messages: Record<string, { topic: NoticeTopic; title: string }> = {
  "Password sign-in": { topic: "security", title: "Password sign-in" },
  "Password changed": { topic: "security", title: "Password changed" },
  "Password reset": { topic: "security", title: "Password reset" },
  "Authenticator code checked": { topic: "security", title: "Authenticator code checked" },
  "Backup code checked": { topic: "security", title: "Backup code checked" },
  "Recovery codes replaced": { topic: "security", title: "Recovery codes replaced" },
  "Two-factor authentication enabled": { topic: "security", title: "Two-factor authentication enabled" },
  "Two-factor authentication disabled": { topic: "security", title: "Two-factor authentication disabled" },
  "Device session revoked": { topic: "security", title: "A device was signed out" },
  "Other device sessions revoked": { topic: "security", title: "Other devices were signed out" },
  "Email verified": { topic: "account", title: "Email verified" },
  "Email changed": { topic: "account", title: "Account email changed" },
  "Account profile updated": { topic: "account", title: "Account profile updated" },
};

export function initialiseNotifications(database: DatabaseSync) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS usebydev_notification_preferences (
      userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      preference TEXT NOT NULL,
      value TEXT NOT NULL,
      PRIMARY KEY (userId, preference)
    );
  `);
}

export function loadAccountNotificationPreferences(database: DatabaseSync, userId: string) {
  const rows = database.prepare("SELECT preference, value FROM usebydev_notification_preferences WHERE userId = ?").all(userId);
  return notificationPreferences(Object.fromEntries(rows.map(({ preference, value }) => [String(preference), JSON.parse(String(value))])));
}

export function accountNotifications(database: DatabaseSync) {
  return {
    id: "usebydev-notifications",
    endpoints: {
      workspaceNotifications: createAuthEndpoint("/workspace-notifications", {
        method: "GET",
        use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        const userId = ctx.context.session.user.id;
        const preferences = loadAccountNotificationPreferences(database, userId);
        const actions = Object.keys(messages);
        const since = new Date(Date.now() - 30 * 86400000).toISOString();
        const rows = database.prepare(`
          SELECT id, action, outcome, createdAt FROM usebydev_account_audit
          WHERE userId = ? AND createdAt >= ? AND action IN (${actions.map(() => "?").join(",")})
          ORDER BY createdAt DESC, id DESC LIMIT 60
        `).all(userId, since, ...actions);
        const events: { time: string; notice: WorkspaceNotice }[] = rows.map(({ id, action, outcome, createdAt }) => {
          const { topic, title } = messages[String(action)];
          const time = String(createdAt);
          return {
            time,
            notice: {
              id: `account-${id}`, topic,
              title: outcome === "failed" ? (action === "Password sign-in" ? "Failed sign-in attempt" : `${title} attempt failed`) : title,
              detail: time,
            },
          };
        });
        const replies = database.prepare(`
          SELECT message.id, message.createdAt, ticket.id AS ticketId, ticket.subject
          FROM usebydev_support_message AS message JOIN usebydev_support_ticket AS ticket ON ticket.id = message.ticketId
          WHERE ticket.userId = ? AND message.author = 'team' AND message.createdAt >= ?
          ORDER BY message.createdAt DESC, message.id DESC LIMIT 60
        `).all(userId, since);
        for (const { id, createdAt, ticketId, subject } of replies) {
          events.push({ time: String(createdAt), notice: {
            id: `support-reply-${id}-${createdAt}`, topic: "team", title: "Support replied",
            detail: String(subject), ticketId: String(ticketId),
          } });
        }
        const notices = events.sort((first, second) => second.time.localeCompare(first.time)).slice(0, 60).map(({ notice }) => notice);
        ctx.setHeader("Cache-Control", "no-store");
        return ctx.json({ preferences, notices });
      }),
      saveNotificationPreference: createAuthEndpoint("/workspace-notifications/preferences", {
        method: "POST",
        use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        const body: unknown = ctx.body;
        const updates = body && typeof body === "object" && !Array.isArray(body) ? Object.entries(body) : [];
        if (!updates.length || updates.length > 3 || updates.some(([key, value]) => !validNotificationPreference(key, value))) {
          throw new APIError("BAD_REQUEST", { message: "Choose a valid notification preference." });
        }

        const statement = database.prepare(`
          INSERT INTO usebydev_notification_preferences (userId, preference, value) VALUES (?, ?, ?)
          ON CONFLICT (userId, preference) DO UPDATE SET value = excluded.value
        `);
        database.exec("BEGIN IMMEDIATE");
        try {
          for (const [key, value] of updates) statement.run(ctx.context.session.user.id, key, JSON.stringify(value));
          database.exec("COMMIT");
        } catch (error) {
          database.exec("ROLLBACK");
          throw error;
        }
        return ctx.json({ status: true });
      }),
    },
  } satisfies BetterAuthPlugin;
}
