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
      usernameMode TEXT,
      email TEXT NOT NULL,
      photo TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS usebydev_profile_username ON usebydev_account_profile(username COLLATE NOCASE);
  `);
  // Existing accounts keep their saved handles. Only record a preference on save.
  database.exec("BEGIN IMMEDIATE");
  try {
    const columns = database.prepare("PRAGMA table_info(usebydev_account_profile)").all();
    if (!columns.some(column => column.name === "usernameMode")) {
      database.exec("ALTER TABLE usebydev_account_profile ADD COLUMN usernameMode TEXT");
    }
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export function readProfile(database: DatabaseSync, userId: string, name: string): ProfileSnapshot {
  const stored = database.prepare(`
    SELECT revision, firstName, lastName, username, usernameMode, email, photo FROM usebydev_account_profile WHERE userId = ?
  `).get(userId);
  if (!stored) {
    const [firstName, ...rest] = name.trim().split(/\s+/);
    return { userId, revision: 0, details: { ...emptyProfile, firstName, lastName: rest.join(" ") } };
  }
  const { revision, usernameMode, ...details } = stored;
  return { userId, revision: Number(revision), details: details as ProfileSnapshot["details"],
    usernameMode: usernameMode === "firstName" || usernameMode === "custom" ? usernameMode : undefined };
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

function writeProfile(database: DatabaseSync, userId: string, name: string, body: ProfileSnapshot): ProfileSnapshot & { unchanged?: boolean } {
  // The session owns the row. The supplied identity only guards against an account switch in another tab.
  if (body?.userId !== userId || !Number.isSafeInteger(body.revision) || body.revision < 0) {
    throw new APIError("CONFLICT", { message: "Reload your profile before saving." });
  }
  if (!body.details || Object.keys(emptyProfile).some(key => typeof body.details[key] !== "string")) {
    throw new APIError("BAD_REQUEST", { message: "Complete the profile form." });
  }
  if (body.usernameMode !== undefined && body.usernameMode !== "custom" && body.usernameMode !== "firstName") {
    throw new APIError("BAD_REQUEST", { message: "Choose a valid username preference." });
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
    const base = readProfile(database, userId, name);
    if (body.revision === base.revision && (body.usernameMode ?? base.usernameMode) === base.usernameMode &&
        Object.keys(emptyProfile).every(key => details[key] === base.details[key])) {
      database.exec("COMMIT");
      return { ...base, unchanged: true };
    }
    const sameUsername = base.revision > 0 && base.details.username.toLowerCase() === username;
    if (username && !sameUsername && usernameTaken(database, userId, username)) {
      throw new APIError("CONFLICT", { code: "USERNAME_TAKEN", message: "That username is taken." });
    }
    const usernameMode = body.usernameMode ?? (sameUsername ? base.usernameMode ?? null : null);
    const result = body.revision === 0
      ? database.prepare(`
        INSERT INTO usebydev_account_profile (revision, firstName, lastName, username, usernameMode, email, photo, userId)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(userId) DO NOTHING
      `).run(revision, firstName, lastName, username, usernameMode, email, photo, userId)
      : database.prepare(`
        UPDATE usebydev_account_profile SET revision = ?, firstName = ?, lastName = ?, username = ?, usernameMode = ?, email = ?, photo = ?
        WHERE userId = ? AND revision = ?
      `).run(revision, firstName, lastName, username, usernameMode, email, photo, userId, body.revision);
    if (!result.changes) throw new APIError("CONFLICT", { message: "Your profile has changed elsewhere." });
    database.prepare(`UPDATE "user" SET name = ?, updatedAt = ? WHERE id = ?`)
      .run([firstName, lastName].filter(Boolean).join(" "), new Date().toISOString(), userId);
    const saved = readProfile(database, userId, firstName);
    database.exec("COMMIT");
    return saved;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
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
        return ctx.json(writeProfile(database, ctx.context.session.user.id, ctx.context.session.user.name, ctx.body));
      }),
    },
  } satisfies BetterAuthPlugin;
}
