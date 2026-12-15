import type { DatabaseSync } from "node:sqlite";
import { APIError, createAuthEndpoint, sensitiveSessionMiddleware } from "better-auth/api";
import type { BetterAuthPlugin } from "better-auth";
import { clearSessionHistory, revokeActiveSessions, sessionHistoryPage } from "./session-history";
import type { SessionDevice, SessionOverview } from "./session-history";

function checkCurrentSession(headers: Headers | undefined, id: string) {
  const expected = headers?.get("x-workspace-session");
  if (expected && expected !== id) {
    throw new APIError("UNAUTHORIZED", { message: "Your sign-in changed. Reload this page." });
  }
}

export function accountSessionManagement(database: DatabaseSync) {
  return {
    id: "usebydev-account-sessions",
    endpoints: {
      listSessionDevices: createAuthEndpoint("/workspace-sessions", {
        method: "GET",
        use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        const { session, internalAdapter } = ctx.context;
        const sessions = await internalAdapter.listSessions(session.user.id, { onlyActiveSessions: true });
        const devices: SessionDevice[] = sessions.map(({ id, createdAt, userAgent }) => ({
          id, createdAt: createdAt.toISOString(), userAgent,
        }));
        ctx.setHeader("Cache-Control", "no-store");
        return ctx.json(devices);
      }),
      sessionOverview: createAuthEndpoint("/workspace-session-overview", {
        method: "GET",
        use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        const { session, internalAdapter, sessionConfig } = ctx.context;
        const sessions = await internalAdapter.listSessions(session.user.id, { onlyActiveSessions: true });
        const raw = ctx.request ? new URL(ctx.request.url).searchParams.get("offset") : null;
        const offset = raw && /^\d{1,9}$/.test(raw) ? Number(raw) : 0;
        const overview: SessionOverview = {
          devices: sessions.map(({ id, createdAt, updatedAt, expiresAt, userAgent, ipAddress }) => ({
            id, createdAt: createdAt.toISOString(), updatedAt: updatedAt.toISOString(), expiresAt: expiresAt.toISOString(), userAgent, ipAddress,
          })),
          ...sessionHistoryPage(database, session.user.id, offset),
          currentId: session.session.id,
          durationDays: sessionConfig.expiresIn / 86400,
        };
        ctx.setHeader("Cache-Control", "no-store");
        return ctx.json(overview);
      }),
      clearSessionHistory: createAuthEndpoint("/workspace-sessions/history/clear", {
        method: "POST",
        use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        checkCurrentSession(ctx.headers, ctx.context.session.session.id);
        clearSessionHistory(database, ctx.context.session.user.id);
        return ctx.json({ status: true });
      }),
      revokeOtherDevices: createAuthEndpoint("/workspace-sessions/revoke-others", {
        method: "POST",
        use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        const { session } = ctx.context;
        checkCurrentSession(ctx.headers, session.session.id);
        const removed = revokeActiveSessions(database, session.user.id, session.session.id);
        return ctx.json({ status: true, unchanged: removed === 0 });
      }),
      revokeSessionDevice: createAuthEndpoint("/workspace-sessions/:id/revoke", {
        method: "POST",
        use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        const { session } = ctx.context;
        checkCurrentSession(ctx.headers, session.session.id);
        const { id } = ctx.params;
        if (id === session.session.id) {
          throw new APIError("BAD_REQUEST", { message: "Use Log out to sign out of this device." });
        }
        const removed = revokeActiveSessions(database, session.user.id, session.session.id, id);
        return ctx.json({ status: true, unchanged: removed === 0 });
      }),
    },
  } satisfies BetterAuthPlugin;
}
