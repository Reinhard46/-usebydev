import { platformOwnerRole } from "./platform-role";
import type { DatabaseSync } from "node:sqlite";
import { APIError, createAuthEndpoint, sensitiveSessionMiddleware } from "better-auth/api";
import type { BetterAuthPlugin } from "better-auth";
import { notificationPreferences, validNotificationPreference } from "../settings/notification-preferences";
import { initializeNotificationTables, listAccountNotices, dismissAccountNotice } from "./notification-feed";

export function initialiseNotifications(database: DatabaseSync) {
  initializeNotificationTables(database);
}

export function loadAccountNotificationPreferences(database: DatabaseSync, userId: string) {
  const rows = database.prepare("SELECT preference, value FROM usebydev_notification_preferences WHERE userId = ?").all(userId);
  const preferences: Record<string, unknown> = {};
  for (const { preference, value } of rows) {
    try {
      preferences[String(preference)] = JSON.parse(String(value));
    } catch {
      // Ignore a damaged entry without discarding the rest of the account preferences.
    }
  }
  return notificationPreferences(preferences);
}

export function accountNotifications(database: DatabaseSync) {
  function isOwner(id: string) {
    return database.prepare("SELECT platformRole FROM user WHERE id = ?").get(id)?.platformRole === platformOwnerRole;
  }

  return {
    id: "usebydev-notifications",
    endpoints: {
      workspaceNotifications: createAuthEndpoint("/workspace-notifications", {
        method: "GET",
        use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        const userId = ctx.context.session.user.id;
        const preferences = loadAccountNotificationPreferences(database, userId);
        const notices = listAccountNotices(database, userId, isOwner(userId));
        ctx.setHeader("Cache-Control", "no-store");
        const hasQuietZone = !!database.prepare(
          "SELECT 1 FROM usebydev_notification_preferences WHERE userId = ? AND preference = 'quietZone'"
        ).get(userId);
        return ctx.json({ accountId: userId, preferences, notices, hasQuietZone });
      }),
      dismissWorkspaceNotification: createAuthEndpoint("/workspace-notifications/dismiss", {
        method: "POST",
        use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        const userId = ctx.context.session.user.id;
        const body = ctx.body;
        if (!body || body.accountId !== userId || typeof body.id !== "string") {
          throw new APIError("BAD_REQUEST", { message: "Refresh your notifications and try again." });
        }
        dismissAccountNotice(database, userId, body.id, isOwner(userId));
        return ctx.json({ status: true });
      }),
      saveNotificationPreference: createAuthEndpoint("/workspace-notifications/preferences", {
        method: "POST",
        use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        if (ctx.body?.accountId !== ctx.context.session.user.id) {
          throw new APIError("BAD_REQUEST", { message: "Refresh your account and try again." });
        }
        const body: unknown = ctx.body.changes;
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
