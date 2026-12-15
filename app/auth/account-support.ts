import type { DatabaseSync } from "node:sqlite";
import { APIError, createAuthEndpoint, sensitiveSessionMiddleware } from "better-auth/api";
import type { BetterAuthPlugin } from "better-auth";
import { supportMessageLimit, supportProjectIdLimit, supportProjectNameLimit, supportSubjectLimit, supportTicketIdPattern } from "../settings/support-data";
import type { SupportProject } from "../settings/support-data";
import { platformOwnerRole } from "./platform-role";
import { initializeSupportTables, matchesAccount, supportStore, SupportError } from "./support-store";

export function initialiseSupport(database: DatabaseSync) {
  initializeSupportTables(database);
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
function forAccount<T>(userId: string, expected: unknown, operation: () => T) {
  if (!matchesAccount(userId, expected)) throw new APIError("FORBIDDEN", { message: "Check your account before continuing." });
  try {
    return operation();
  } catch (error) {
    if (error instanceof SupportError) throw new APIError(error.status, { message: error.message });
    throw error;
  }
}

function query(request?: Request) {
  return new URLSearchParams(request ? new URL(request.url).search : "");
}

export function accountSupport(database: DatabaseSync) {
  const store = supportStore(database, platformOwnerRole);
  const get = { method: "GET" as const, use: [sensitiveSessionMiddleware] };
  const post = { method: "POST" as const, use: [sensitiveSessionMiddleware] };

  return {
    id: "usebydev-support",
    endpoints: {
      workspaceSupport: createAuthEndpoint("/workspace-support", get, async (ctx) => {
        ctx.setHeader("Cache-Control", "no-store");
        const id = ctx.context.session.user.id;
        return ctx.json(forAccount(id, ctx.headers?.get("x-support-account"), () =>
          store.inbox(id, query(ctx.request), ctx.headers?.get("x-support-version"))));
      }),
      workspaceSupportCreate: createAuthEndpoint("/workspace-support/create", post, async (ctx) => {
        ctx.setHeader("Cache-Control", "no-store");
        const id = ctx.context.session.user.id;
        return ctx.json(forAccount(id, ctx.body?.accountId, () =>
          store.create(id, readRequestId(ctx.body.requestId),
            requiredText(ctx.body.subject, supportSubjectLimit, "Enter a valid subject."),
            requiredText(ctx.body.message, supportMessageLimit, "Enter a valid message."), readProject(ctx.body.project))));
      }),
      workspaceSupportThread: createAuthEndpoint("/workspace-support/:id", get, async (ctx) => {
        ctx.setHeader("Cache-Control", "no-store");
        const id = ctx.context.session.user.id;
        return ctx.json(forAccount(id, ctx.headers?.get("x-support-account"), () =>
          store.thread(id, readRequestId(ctx.params.id), query(ctx.request))));
      }),
      workspaceSupportReply: createAuthEndpoint("/workspace-support/:id/reply", post, async (ctx) => {
        ctx.setHeader("Cache-Control", "no-store");
        const id = ctx.context.session.user.id;
        return ctx.json(forAccount(id, ctx.body?.accountId, () =>
          store.reply(id, readRequestId(ctx.params.id), ctx.body.asTeam === true, readRequestId(ctx.body.requestId),
            requiredText(ctx.body.message, supportMessageLimit, "Enter a valid reply."))));
      }),
      workspaceSupportStatus: createAuthEndpoint("/workspace-support/:id/status", post, async (ctx) => {
        ctx.setHeader("Cache-Control", "no-store");
        const id = ctx.context.session.user.id;
        return ctx.json(forAccount(id, ctx.body?.accountId, () =>
          {
            if (typeof ctx.body.resolved !== "boolean") throw new APIError("BAD_REQUEST", { message: "Choose a valid status." });
            return store.resolve(id, readRequestId(ctx.params.id), ctx.body.asTeam === true, ctx.body.resolved);
          }));
      }),
    },
  } satisfies BetterAuthPlugin;
}
