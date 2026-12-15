import { createHash, randomUUID } from "node:crypto";
import type { BetterAuthPlugin, GenericEndpointContext } from "better-auth";
import { APIError, createAuthEndpoint, createAuthMiddleware, getAuthoritativeSessionFromCtx, sensitiveSessionMiddleware } from "better-auth/api";
import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";

const protectedPaths = new Set([
  "/email-otp/change-email", "/two-factor/generate-backup-codes", "/two-factor/disable", "/delete-user",
]);

type IdentityCheck = (headers: Headers, password: string, factor?: { code: string; recovery: boolean }) => Promise<void>;
type Session = { session: { id: string }; user: { id: string; email?: string; twoFactorEnabled?: boolean } };

function binding(session: Session, action: string, address: string) {
  return createHash("sha256").update(JSON.stringify([
    session.user.id, session.session.id, session.user.email, !!session.user.twoFactorEnabled, action, address,
  ])).digest("hex");
}

function targetAddress(body: unknown) {
  const email = (body as { newEmail?: unknown })?.newEmail;
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

const resendKey = (session: Session, email: string) => "account-resend-" + binding(session, "resend", email);

// The current-inbox code is consumed by Better Auth on the first request. Keep a
// short-lived encrypted copy of the second message for that session only. Resends
// never refresh the verification window or reset the code's attempt counter.
export async function rememberEmailChange(ctx: GenericEndpointContext, email: string, code: string) {
  const session = ctx.context.session;
  if (!session) throw new APIError("UNAUTHORIZED", { message: "Sign in again." });
  const identifier = resendKey(session, email);
  const adapter = ctx.context.internalAdapter;
  await adapter.deleteVerificationByIdentifier(identifier);
  await adapter.createVerificationValue({
    identifier, expiresAt: new Date(Date.now() + 600_000),
    value: await symmetricEncrypt({ key: ctx.context.secretConfig, data: code }),
  });
}

export function accountProtection(verify: IdentityCheck, resend: (email: string, code: string) => Promise<void>) {
  return {
    id: "usebydev-account-protection",
    endpoints: {
      resendNewEmail: createAuthEndpoint("/workspace-email/resend", {
        method: "POST", use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        const email = targetAddress(ctx.body);
        const identifier = resendKey(ctx.context.session, email);
        const record = await ctx.context.internalAdapter.findVerificationValue(identifier);
        if (!record || record.expiresAt.getTime() <= Date.now()) {
          throw new APIError("BAD_REQUEST", { message: "Start over to verify your current email again." });
        }
        await resend(email, await symmetricDecrypt({ key: ctx.context.secretConfig, data: record.value }));
        return ctx.json({ success: true });
      }),
      confirmAccountAction: createAuthEndpoint("/workspace-confirm-action", {
        method: "POST", use: [sensitiveSessionMiddleware],
      }, async (ctx) => {
        const session: Session = ctx.context.session;
        const { action, password, code, recovery } = ctx.body ?? {};
        if (!protectedPaths.has(action) || typeof password !== "string" || !password || password.length > 128) {
          throw new APIError("BAD_REQUEST", { message: "Confirm your current password." });
        }
        const address = action === "/email-otp/change-email" ? targetAddress(ctx.body) : "";
        if (session.user.twoFactorEnabled && (typeof code !== "string" || !code || code.length > 128)) {
          throw new APIError("BAD_REQUEST", { message: "Enter your authenticator or recovery code." });
        }
        await verify(ctx.headers!, password, session.user.twoFactorEnabled ? { code, recovery: recovery === true } : undefined);
        // The client immediately submits this one-use proof with the action.
        // Never place it in a URL, cookie, or browser storage.
        const proof = randomUUID();
        await ctx.context.internalAdapter.createVerificationValue({
          identifier: "account-action-" + proof, value: binding(session, action, address), expiresAt: new Date(Date.now() + 60_000),
        });
        ctx.setHeader("Cache-Control", "no-store");
        return ctx.json({ proof });
      }),
    },
    hooks: {
      before: [{
        matcher: (ctx) => protectedPaths.has(ctx.path) || ctx.path === "/two-factor/enable",
        handler: createAuthMiddleware(async (ctx) => {
          const session: Session = await getAuthoritativeSessionFromCtx(ctx);
          if (!session) throw new APIError("UNAUTHORIZED", { message: "Sign in again." });
          if (ctx.path === "/two-factor/enable") {
            if (session.user.twoFactorEnabled) throw new APIError("BAD_REQUEST", { message: "Your authenticator is already enabled." });
            return;
          }
          // Deleting a password-only account already verifies the submitted password.
          if (ctx.path === "/delete-user" && !session.user.twoFactorEnabled) return;
          const proof = ctx.headers?.get("x-account-confirmation");
          const address = ctx.path === "/email-otp/change-email" ? targetAddress(ctx.body) : "";
          const record = proof && await ctx.context.internalAdapter.consumeVerificationValue("account-action-" + proof);
          if (!record || record.expiresAt.getTime() <= Date.now() || record.value !== binding(session, ctx.path, address)) {
            throw new APIError("FORBIDDEN", { message: "Confirm your identity again before continuing." });
          }
        }),
      }],
    },
  } satisfies BetterAuthPlugin;
}
