import { APIError } from "better-auth/api";
import type { DatabaseSync } from "node:sqlite";
import { createAuthEndpoint, createAuthMiddleware, getAuthoritativeSessionFromCtx, getIP, isAPIError, sensitiveSessionMiddleware } from "better-auth/api";
import type { BetterAuthPlugin } from "better-auth";
import { after } from "next/server";
import { auditDays, auditExportLimit, auditRanges } from "../settings/audit-data";
import type { AccountAudit, AuditEvent, AuditGroup } from "../settings/audit-data";

// The link endpoint receives no email. Associate its successful reset with
// the account resolved by Better Auth, never with a caller-supplied identity.
const resetUsers = new WeakMap<Request, { id: string; email: string }>();
export function rememberPasswordReset(request: Request, user: { id: string; email: string }) {
  resetUsers.set(request, { id: user.id, email: user.email });
}

const auditedActions: Record<string, string> = {
  "/reset-password": "Password reset",
  "/get-session": "Account profile read",
  "/sign-in/email": "Password sign-in",
  "/sign-up/email": "Account created",
  "/sign-out": "Signed out",
  "/change-password": "Password changed",
  "/workspace-profile/save": "Account profile updated",
  "/update-user": "Account profile updated",
  "/email-otp/verify-email": "Email verified",
  "/email-otp/change-email": "Email changed",
  "/email-otp/reset-password": "Password reset",
  "/two-factor/generate-backup-codes": "Recovery codes replaced",
  "/two-factor/enable": "Two-factor setup requested",
  "/two-factor/disable": "Two-factor authentication disabled",
  "/two-factor/verify-totp": "Authenticator code checked",
  "/two-factor/verify-backup-code": "Backup code checked",
  "/workspace-sessions/:id/revoke": "Device session revoked",
  "/workspace-sessions/revoke-others": "Other device sessions revoked",
  "/revoke-other-sessions": "Other device sessions revoked",
  "/workspace-sessions/history/clear": "Session history cleared",
};
const accountEmailActions = new Set(["/sign-in/email", "/sign-up/email", "/email-otp/verify-email", "/email-otp/reset-password"]);
const securityEmailActions = new Set(["/change-password", "/reset-password", "/email-otp/reset-password", "/email-otp/change-email", "/two-factor/disable", "/two-factor/generate-backup-codes"]);
const signInActions = new Set(["/sign-in/email", "/two-factor/verify-totp", "/two-factor/verify-backup-code"]);

export function initialiseAccountAudit(database: DatabaseSync) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS usebydev_account_audit (
      id INTEGER PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      createdAt TEXT NOT NULL,
      action TEXT NOT NULL,
      subject TEXT NOT NULL,
      outcome TEXT NOT NULL CHECK (outcome IN ('succeeded', 'failed')),
      ipAddress TEXT
    );
    CREATE INDEX IF NOT EXISTS usebydev_account_audit_user_time
      ON usebydev_account_audit(userId, createdAt DESC, id DESC);
  `);
}

export function accountAudit(database: DatabaseSync, sendSecurityAlert?: (userId: string, subject: string, previousEmail?: string) => Promise<void>) {
  const before = new WeakMap<Request, { email: string; enabled: boolean }>();
  return {
    id: "usebydev-account-audit",
    endpoints: {
      workspaceAudit: createAuthEndpoint("/workspace-audit", {
        method: "GET",
        use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        ctx.setHeader("Cache-Control", "no-store");
        const expected = ctx.headers?.get("x-workspace-session");
        if (expected && expected !== ctx.context.session.session.id) {
          throw new APIError("UNAUTHORIZED", { message: "Sign in again to view activity." });
        }
        const params = ctx.request ? new URL(ctx.request.url).searchParams : new URLSearchParams();
        const days = auditRanges.find(({ value }) => value === params.get("days"))?.value ?? "30";
        const now = new Date().toISOString();
        if (params.get("scope") === "project") {
          return ctx.json({ through: now, actions: [], records: [], groups: [] });
        }
        const today = now.slice(0, 10);
        const since = auditDays(days, today)[0] + "T00:00:00.000Z";
        const action = (params.get("action") ?? "").slice(0, 120);
        const query = (params.get("q") ?? "").trim().slice(0, 200);
        const userId = ctx.context.session.user.id;
        const dateFilter = "userId = ? AND createdAt BETWEEN ? AND ?";
        const filtered = `${dateFilter} AND (? = '' OR action = ?)
          AND (? = '' OR instr(lower(action || ' ' || subject || ' ' || outcome || ' ' || coalesce(ipAddress, '')), lower(?)) > 0)`;
        const values = [userId, since, now, action, action, query, query];

        const actions = database.prepare(`SELECT DISTINCT action FROM usebydev_account_audit WHERE ${dateFilter} ORDER BY action`)
          .all(userId, since, now).map(({ action }) => String(action));
        const records = database.prepare(`
          SELECT 'account-' || id AS id, createdAt, action, subject, outcome, ipAddress
          FROM usebydev_account_audit WHERE ${filtered}
          ORDER BY createdAt DESC, usebydev_account_audit.id DESC LIMIT ?
        `).all(...values, auditExportLimit) as AuditEvent[];
        const groups = database.prepare(`
          SELECT substr(createdAt, 1, 10) AS day, action, count(*) AS count, sum(outcome = 'failed') AS failed
          FROM usebydev_account_audit WHERE ${filtered} GROUP BY day, action
        `).all(...values) as AuditGroup[];

        const result: AccountAudit = { actions, records, groups, through: now };
        return ctx.json(result);
      }),
    },
    hooks: {
      before: [{
        matcher: (context) => ["/sign-out", "/email-otp/change-email", "/two-factor/verify-totp"].includes(context.path),
        handler: createAuthMiddleware(async (ctx) => {
          try {
            const session = await getAuthoritativeSessionFromCtx(ctx);
            if (ctx.request && session?.user) {
              before.set(ctx.request, { email: session.user.email, enabled: !!session.user.twoFactorEnabled });
            }
          } catch {
            console.error("Could not identify the account for the account audit entry.");
          }
        }),
      }],
      after: [{
        matcher: (context) => Boolean(context.path && Object.hasOwn(auditedActions, context.path)),
        handler: createAuthMiddleware(async (ctx) => {
          try {
            const path = ctx.path;
            const previous = ctx.request && before.get(ctx.request);
            const result = ctx.context.returned as { user?: { id: string; email: string }; status?: boolean; twoFactorRedirect?: boolean } | null;
            const failure = isAPIError(result) || result?.status === false;
            if (path === "/get-session" && (!ctx.request || !result?.user || failure)) return;
            if (result?.twoFactorRedirect) return;
            if ((path === "/workspace-profile/save" || path.startsWith("/workspace-sessions/")) &&
              (result as { unchanged?: boolean })?.unchanged) return;
            const activated = path === "/two-factor/verify-totp" && previous && !previous.enabled && !failure;
            const action = activated ? "Two-factor authentication enabled" : auditedActions[path];

            let user = path === "/reset-password" ? ctx.request && resetUsers.get(ctx.request)
              : result?.user ?? ctx.context.newSession?.user;
            if (path === "/reset-password" && !user) return;
            if (!user) {
              const { email } = (ctx.body ?? {}) as { email?: unknown };
              user = accountEmailActions.has(path) && typeof email === "string"
                ? database.prepare('SELECT id, email FROM "user" WHERE email = ?')
                  .get(email.trim().toLowerCase()) as { id: string; email: string } | undefined
                : ctx.context.session?.user;
            }
            if (!user) return;

            const ip = ctx.request ?? ctx.headers;
            const ipAddress = ip ? getIP(ip, ctx.context.options) : null;
            const now = new Date();
            const dedupe = path === "/get-session" ? new Date(now.getTime() - 300000).toISOString() : null;
            database.prepare(`
              INSERT INTO usebydev_account_audit(userId, createdAt, action, subject, outcome, ipAddress)
              SELECT ?, ?, ?, ?, ?, ? WHERE ? IS NULL OR NOT EXISTS (
                SELECT 1 FROM usebydev_account_audit WHERE userId = ? AND action = ? AND ipAddress IS ? AND createdAt >= ?
              )
            `).run(user.id, now.toISOString(), action, user.email, failure ? "failed" : "succeeded", ipAddress,
              dedupe, user.id, action, ipAddress, dedupe);

            if (sendSecurityAlert && !failure) {
              const userId = user.id;
              if (activated || securityEmailActions.has(path)) {
                if (path === "/email-otp/change-email" && previous?.email) {
                  after(() => sendSecurityAlert(userId, action, previous.email));
                }
                after(() => sendSecurityAlert(userId, action));
              } else if (signInActions.has(path) && ctx.context.newSession) {
                const device = ctx.context.newSession.session;
                const known = database.prepare(`
                  SELECT 1 FROM session WHERE userId = ? AND id <> ? AND userAgent IS ? AND ipAddress IS ?
                  UNION ALL SELECT 1 FROM usebydev_session_history WHERE userId = ? AND userAgent IS ? AND ipAddress IS ?
                  LIMIT 1
                `).get(userId, device.id, device.userAgent ?? null, device.ipAddress ?? null,
                  userId, device.userAgent ?? null, device.ipAddress ?? null);
                if (!known) after(() => sendSecurityAlert(userId, "Sign-in from a new device"));
              }
            }
          } catch {
            console.error("Could not record a Usebydev account audit event.");
          }
        }),
      }],
    },
  } satisfies BetterAuthPlugin;
}
