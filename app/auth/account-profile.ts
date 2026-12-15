import type { DatabaseSync } from "node:sqlite";
import { APIError, createAuthEndpoint, sensitiveSessionMiddleware } from "better-auth/api";
import type { BetterAuthPlugin } from "better-auth";
import { emptyProfile, normaliseProfile, profileErrors, usernamePattern } from "../settings/profile-details";
import type { ProfileSnapshot } from "../settings/profile-details";

export function initialiseProfile(database: DatabaseSync) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS usebydev_account_profile (
      userId TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
      revision INTEGER NOT NULL,
      firstName TEXT NOT NULL,
      lastName TEXT NOT NULL,
      username TEXT NOT NULL,
      email TEXT NOT NULL,
      photo TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS usebydev_profile_username ON usebydev_account_profile(username COLLATE NOCASE);
  `);
}

export function readProfile(database: DatabaseSync, userId: string, name: string): ProfileSnapshot {
  const stored = database.prepare(`
    SELECT revision, firstName, lastName, username, email, photo FROM usebydev_account_profile WHERE userId = ?
  `).get(userId);
  if (!stored) {
    const [firstName, ...rest] = name.trim().split(/\s+/);
    return { userId, revision: 0, details: { ...emptyProfile, firstName, lastName: rest.join(" ") } };
  }
  const { revision, ...details } = stored;
  return { userId, revision: Number(revision), details: details as ProfileSnapshot["details"] };
}

function usernameTaken(database: DatabaseSync, userId: string, username: string) {
  return Boolean(database.prepare(
    "SELECT 1 FROM usebydev_account_profile WHERE username = ? COLLATE NOCASE AND userId <> ? LIMIT 1"
  ).get(username, userId));
}

function checkUsername(database: DatabaseSync, userId: string, username: string) {
  if (typeof username !== "string" || !usernamePattern.test(username)) {
    throw new APIError("BAD_REQUEST", { message: "Enter a valid username." });
  }
  if (!usernameTaken(database, userId, username)) return { available: true };
  for (let i = 2; i <= 10; i++) {
    const suffix = "_" + (i < 6 ? i : Math.floor(1000 + Math.random() * 9000));
    const suggestion = username.slice(0, 30 - suffix.length) + suffix;
    if (!usernameTaken(database, userId, suggestion)) return { available: false, suggestion };
  }
  return { available: false };
}

function writeProfile(database: DatabaseSync, userId: string, body: ProfileSnapshot): ProfileSnapshot {
  // The session owns the row. The supplied identity only guards against an account switch in another tab.
  if (body?.userId !== userId || !Number.isSafeInteger(body.revision) || body.revision < 0) {
    throw new APIError("CONFLICT", { message: "Reload your profile before saving." });
  }
  if (!body.details || Object.keys(emptyProfile).some(key => typeof body.details[key] !== "string")) {
    throw new APIError("BAD_REQUEST", { message: "Complete the profile form." });
  }
  const details = normaliseProfile(body.details);
  const error = Object.values(profileErrors(details))[0];
  if (error) throw new APIError("BAD_REQUEST", { message: error });
  const { firstName, lastName, username, email, photo } = details;
  const revision = body.revision + 1;
  // Keep the display name used by public search and the private profile in the same transaction.
  database.exec("BEGIN IMMEDIATE");
  try {
    // Check inside the write lock. Leave existing handles alone, including any legacy duplicates.
    if (username && usernameTaken(database, userId, username) && !database.prepare(
      "SELECT 1 FROM usebydev_account_profile WHERE userId = ? AND username = ? COLLATE NOCASE"
    ).get(userId, username)) {
      throw new APIError("CONFLICT", { code: "USERNAME_TAKEN", message: "That username is taken." });
    }
    const result = body.revision === 0
      ? database.prepare(`
        INSERT INTO usebydev_account_profile (revision, firstName, lastName, username, email, photo, userId)
        VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(userId) DO NOTHING
      `).run(revision, firstName, lastName, username, email, photo, userId)
      : database.prepare(`
        UPDATE usebydev_account_profile SET revision = ?, firstName = ?, lastName = ?, username = ?, email = ?, photo = ?
        WHERE userId = ? AND revision = ?
      `).run(revision, firstName, lastName, username, email, photo, userId, body.revision);
    if (!result.changes) throw new APIError("CONFLICT", { message: "Your profile has changed elsewhere." });
    database.prepare(`UPDATE "user" SET name = ?, updatedAt = ? WHERE id = ?`)
      .run([firstName, lastName].filter(Boolean).join(" "), new Date().toISOString(), userId);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  return { userId, revision, details };
}

export function accountProfile(database: DatabaseSync) {
  return {
    id: "usebydev-profile",
    endpoints: {
      workspaceProfile: createAuthEndpoint("/workspace-profile", {
        method: "GET", use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        ctx.setHeader("Cache-Control", "private, no-store");
        const { id, name } = ctx.context.session.user;
        return ctx.json(readProfile(database, id, name));
      }),
      checkWorkspaceUsername: createAuthEndpoint("/workspace-profile/username", {
        method: "POST", use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        ctx.setHeader("Cache-Control", "private, no-store");
        return ctx.json(checkUsername(database, ctx.context.session.user.id, ctx.body?.username));
      }),
      saveWorkspaceProfile: createAuthEndpoint("/workspace-profile/save", {
        method: "POST", use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        ctx.setHeader("Cache-Control", "private, no-store");
        return ctx.json(writeProfile(database, ctx.context.session.user.id, ctx.body));
      }),
    },
  } satisfies BetterAuthPlugin;
}
