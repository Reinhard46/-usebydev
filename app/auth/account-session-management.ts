import type { DatabaseSync } from "node:sqlite";
import { APIError, createAuthEndpoint, sensitiveSessionMiddleware } from "better-auth/api";
import type { BetterAuthPlugin } from "better-auth";
import { clearSessionHistory, listSessionHistory } from "./session-history";
import type { SessionDevice, SessionOverview } from "./session-history";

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
        const overview: SessionOverview = {
          devices: sessions.map(({ id, createdAt, updatedAt, expiresAt, userAgent, ipAddress }) => ({
            id, createdAt: createdAt.toISOString(), updatedAt: updatedAt.toISOString(), expiresAt: expiresAt.toISOString(), userAgent, ipAddress,
          })),
          history: listSessionHistory(database, session.user.id),
          durationDays: sessionConfig.expiresIn / 86400,
        };
        ctx.setHeader("Cache-Control", "no-store");
        return ctx.json(overview);
      }),
      clearSessionHistory: createAuthEndpoint("/workspace-sessions/history/clear", {
        method: "POST",
        use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        clearSessionHistory(database, ctx.context.session.user.id);
        return ctx.json({ status: true });
      }),
      revokeSessionDevice: createAuthEndpoint("/workspace-sessions/:id/revoke", {
        method: "POST",
        use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        const { session, internalAdapter } = ctx.context;
        const { id } = ctx.params;
        if (id === session.session.id) {
          throw new APIError("BAD_REQUEST", { message: "Use Log out to sign out of this device." });
        }
        const sessions = await internalAdapter.listSessions(session.user.id, { onlyActiveSessions: true });
        const device = sessions.find((entry) => entry.id === id);
        if (device) await internalAdapter.deleteSession(device.token);
        return ctx.json({ status: true });
      }),
    },
  } satisfies BetterAuthPlugin;
}
