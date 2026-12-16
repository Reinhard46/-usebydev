import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { APIError, createAuthEndpoint, sensitiveSessionMiddleware } from "better-auth/api";
import type { BetterAuthPlugin } from "better-auth";
import { isRetentionPeriod, matchesPrivacyAccount, privacyDefaults } from "../settings/privacy-data";
import type { PrivacySnapshot } from "../settings/privacy-data";
import { loadAccountNotificationPreferences } from "./account-notifications";
import { readProfile } from "./account-profile";
import { listSessionHistory } from "./session-history";

type PrivacyRow = Omit<PrivacySnapshot, "trainingOptOut"> & { trainingOptOut: number };
export type PublicProfile = { id: string; name: string };

export function initialisePrivacy(database: DatabaseSync) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS usebydev_account_privacy (
      userId TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
      profileId TEXT NOT NULL UNIQUE,
      visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'public')),
      trainingOptOut INTEGER NOT NULL DEFAULT 1 CHECK (trainingOptOut IN (0, 1)),
      chatRetention TEXT NOT NULL DEFAULT '1-year',
      snapshotRetention TEXT NOT NULL DEFAULT 'forever',
      exportRequestedAt TEXT
    );
  `);
}

function readPrivacy(database: DatabaseSync, userId: string): PrivacySnapshot {
  const row = database.prepare(`
    SELECT profileId, visibility, trainingOptOut, chatRetention, snapshotRetention, exportRequestedAt
    FROM usebydev_account_privacy WHERE userId = ?
  `).get(userId) as PrivacyRow | undefined;
  return row ? { ...row, trainingOptOut: Boolean(row.trainingOptOut) } : privacyDefaults;
}

export function readPublicProfile(database: DatabaseSync, id: string) {
  return database.prepare(`
    SELECT privacy.profileId AS id, account.name FROM usebydev_account_privacy AS privacy
    JOIN "user" AS account ON account.id = privacy.userId
    WHERE privacy.profileId = ? AND privacy.visibility = 'public' AND account.emailVerified = 1
  `).get(id) as PublicProfile | undefined;
}

export function findPublicProfiles(database: DatabaseSync, name: string) {
  return database.prepare(`
    SELECT privacy.profileId AS id, account.name FROM usebydev_account_privacy AS privacy
    JOIN "user" AS account ON account.id = privacy.userId
    WHERE privacy.visibility = 'public' AND account.emailVerified = 1 AND instr(lower(account.name), lower(?)) > 0
    ORDER BY account.name COLLATE NOCASE, privacy.profileId LIMIT 40
  `).all(name) as PublicProfile[];
}

function readPreference(body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return;
  const updates = Object.entries(body);
  if (updates.length !== 1) return;
  const [[key, value]] = updates;
  if (key === "visibility" && (value === "public" || value === "private")) return { key, value };
  if (key === "trainingOptOut" && typeof value === "boolean") return { key, value: Number(value) };
  if ((key === "chatRetention" || key === "snapshotRetention") && isRetentionPeriod(value)) return { key, value };
}

function accountExport(database: DatabaseSync, userId: string, privacy: PrivacySnapshot) {
  const account = database.prepare(`
    SELECT id, name, email, emailVerified, createdAt, updatedAt, twoFactorEnabled FROM "user" WHERE id = ?
  `).get(userId);
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    account,
    profile: readProfile(database, userId, String(account?.name ?? "")).details,
    privacy,
    notifications: loadAccountNotificationPreferences(database, userId),
    devices: database.prepare(`
      SELECT createdAt, updatedAt, expiresAt, userAgent, ipAddress FROM session
      WHERE userId = ? AND julianday(expiresAt) > julianday('now') ORDER BY createdAt
    `).all(userId),
    deviceHistory: listSessionHistory(database, userId),
    accountActivity: database.prepare(`
      SELECT createdAt, action, subject, outcome, ipAddress FROM usebydev_account_audit WHERE userId = ? ORDER BY id
    `).all(userId),
    supportTickets: database.prepare(`
      SELECT id, subject, projectId, projectName, waitingOn, updatedAt, resolvedAt
      FROM usebydev_support_ticket LEFT JOIN usebydev_support_resolution ON ticketId = id
      WHERE userId = ? ORDER BY updatedAt
    `).all(userId),
    supportMessages: database.prepare(`
      SELECT message.ticketId, message.author, message.body, message.createdAt
      FROM usebydev_support_message AS message JOIN usebydev_support_ticket AS ticket ON ticket.id = message.ticketId
      WHERE ticket.userId = ? ORDER BY message.id
    `).all(userId),
  };
}

function checkPrivacyAccount(id: string, expected?: string | null) {
  if (!matchesPrivacyAccount(id, expected)) {
    throw new APIError("CONFLICT", { message: "Your signed-in account changed. Check it before continuing." });
  }
}

export function accountPrivacy(database: DatabaseSync) {
  return {
    id: "usebydev-privacy",
    endpoints: {
      workspacePrivacy: createAuthEndpoint("/workspace-privacy", {
        method: "GET", use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        checkPrivacyAccount(ctx.context.session.user.id, ctx.headers?.get("x-privacy-account"));
        ctx.setHeader("Cache-Control", "private, no-store");
        const userId = ctx.context.session.user.id;
        return ctx.json({ ...readPrivacy(database, userId), accountId: userId });
      }),
      savePrivacyPreference: createAuthEndpoint("/workspace-privacy/preferences", {
        method: "POST", use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        checkPrivacyAccount(ctx.context.session.user.id, ctx.headers?.get("x-privacy-account"));
        const update = readPreference(ctx.body);
        if (!update) throw new APIError("BAD_REQUEST", { message: "Choose a valid privacy preference." });
        if (update.key === "visibility" && update.value === "public" && !ctx.context.session.user.emailVerified) {
          throw new APIError("FORBIDDEN", { message: "Verify your account before making your profile public." });
        }
        const userId = ctx.context.session.user.id;
        database.prepare(`
          INSERT INTO usebydev_account_privacy (userId, profileId, ${update.key}) VALUES (?, ?, ?)
          ON CONFLICT (userId) DO UPDATE SET ${update.key} = excluded.${update.key}
        `).run(userId, randomUUID(), update.value);
        ctx.setHeader("Cache-Control", "private, no-store");
        return ctx.json({ ...readPrivacy(database, userId), accountId: userId });
      }),
      requestPrivacyExport: createAuthEndpoint("/workspace-privacy/export", {
        method: "POST", use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        checkPrivacyAccount(ctx.context.session.user.id, ctx.headers?.get("x-privacy-account"));
        const userId = ctx.context.session.user.id;
        database.prepare(`
          INSERT INTO usebydev_account_privacy (userId, profileId, exportRequestedAt) VALUES (?, ?, ?)
          ON CONFLICT (userId) DO UPDATE SET exportRequestedAt = excluded.exportRequestedAt
        `).run(userId, randomUUID(), new Date().toISOString());
        ctx.setHeader("Cache-Control", "private, no-store");
        return ctx.json({ ...readPrivacy(database, userId), accountId: userId });
      }),
      downloadPrivacyExport: createAuthEndpoint("/workspace-privacy/export", {
        method: "GET", use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        checkPrivacyAccount(ctx.context.session.user.id, ctx.headers?.get("x-privacy-account"));
        const userId = ctx.context.session.user.id;
        const privacy = readPrivacy(database, userId);
        if (!privacy.exportRequestedAt) throw new APIError("NOT_FOUND", { message: "Request an export first." });
        ctx.setHeader("Cache-Control", "private, no-store");
        ctx.setHeader("Content-Disposition", 'attachment; filename="usebydev-account-data.json"');
        return ctx.json(accountExport(database, userId, privacy));
      }),
    },
  } satisfies BetterAuthPlugin;
}
