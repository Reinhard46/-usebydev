import { AsyncLocalStorage } from "node:async_hooks";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { APIError } from "better-auth/api";
import { accountProtection, rememberEmailChange } from "./account-protection";
import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { emailOTP, twoFactor } from "better-auth/plugins";
import nodemailer from "nodemailer";
import { initializeConnections } from "../connections/store";
import { accountSender, deliver } from "../connections/providers";
import { accountAudit, initialiseAccountAudit } from "./account-audit";
import { accountNotifications, initialiseNotifications, loadAccountNotificationPreferences } from "./account-notifications";
import { inQuietHours } from "../settings/notification-preferences";
import { accountSessionManagement } from "./account-session-management";
import { accountSupport, initialiseSupport } from "./account-support";
import { accountLegal, initialiseLegal } from "./account-legal";
import { accountProfile, initialiseProfile } from "./account-profile";
import { accountPrivacy, findPublicProfiles, initialisePrivacy, readPublicProfile } from "./account-privacy";
import { initialiseSessionHistory, recordSessionEnd } from "./session-history";
import { accountConfig, accountMailConfig } from "./config";

// Better Auth waits for its email callback but logs and swallows callback errors.
// Keep delivery failures scoped to the current email-change request, never to
// public signup or recovery requests (which must not disclose account existence).
const delivery = new AsyncLocalStorage<{ failed: boolean }>();

export async function withEmailChangeDelivery(handle: () => Promise<Response>) {
  const state = { failed: false };
  const response = await delivery.run(state, handle);
  if (!state.failed) return response;
  return Response.json({ code: "MAIL_FAILED", message: "We couldn’t send the code. Please try again." },
    { status: 503, headers: { "Cache-Control": "no-store" } });
}

function initialiseAuth(config: NonNullable<ReturnType<typeof accountConfig>>) {
  const file = process.env.USEBYDEV_AUTH_DATABASE || join(process.cwd(), ".usebydev", "accounts", "auth.sqlite");
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const database = new DatabaseSync(file);
  database.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  const mail = accountMailConfig();
  const transport = mail && nodemailer.createTransport({
    host: mail.host, port: mail.port, secure: mail.secure, requireTLS: mail.requireTLS, auth: mail.auth,
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
  });

  async function sendMessage(to: string, subject: string, text: string) {
    const sender = accountSender(database);
    if (sender) return deliver(sender,to,subject,text);
    if (!mail || !transport) throw new Error("Mail unavailable");
    const receipt = await transport.sendMail({ from: mail.from, to, subject, text });
    if (!receipt.accepted.length) throw new Error("Mail refused");
  }

  async function sendCode(email: string, subject: string, code: string, repeat = false) {
    const failure = new APIError("SERVICE_UNAVAILABLE", { code: "MAIL_FAILED", message: "We couldn’t send the code. Please try again." });
    try {
      await sendMessage(email, subject, `${subject}: ${code}\n\n${repeat ? "This code expires 10 minutes after the first message." : "This code expires in 10 minutes."} If you did not request it, you can ignore this message.`);
    } catch {
      console.error("Usebydev account email delivery failed. Check the mail service.");
      throw failure;
    }
  }

  async function sendNotice(userId: string, subject: string, text: string, delivery: "required" | "project", previousEmail?: string) {
    try {
      if (!transport && !accountSender(database)) return;
      if (delivery === "project") {
        const preferences = loadAccountNotificationPreferences(database, userId);
        if (!preferences.emailProjects || inQuietHours(preferences)) return;
      }
      const recipient = previousEmail ? { email: previousEmail } : database.prepare('SELECT email FROM "user" WHERE id = ? AND emailVerified = 1').get(userId);
      if (typeof recipient?.email !== "string") return;
      await sendMessage(recipient.email,subject,text);
    } catch {
      console.error("Usebydev could not deliver an account notification.");
    }
  }

  const auth = betterAuth({
    appName: "Usebydev",
    baseURL: config.baseURL,
    secret: config.secret,
    database,
    trustedOrigins: [config.baseURL],
    disabledPaths: [
      "/sign-in/email-otp", "/email-otp/create-verification-otp", "/email-otp/get-verification-otp", "/forget-password/email-otp",
      "/request-password-reset", "/reset-password", "/change-email",
    ],
    advanced: {
      useSecureCookies: !config.local,
      ipAddress: { ipAddressHeaders: ["x-forwarded-for"] },
    },
    databaseHooks: {
      session: {
        delete: {
          after: async (session, ctx) => {
            if (ctx?.path === "/sign-out") {
              recordSessionEnd(database, session.userId, session.id, "signed_out");
            } else if (ctx?.path && ["/revoke-session", "/revoke-other-sessions", "/revoke-sessions"].includes(ctx.path)) {
              recordSessionEnd(database, session.userId, session.id, "revoked");
            }
          },
        },
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 14, freshAge: 60 * 15, cookieCache: { enabled: false } },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 60, customRules: {
      "/workspace-legal/contact": { window: 60, max: 4 },
      "/workspace-confirm-action": { window: 60, max: 5 },
      "/workspace-email/resend": { window: 60, max: 3 },
      "/sign-up/email": { window: 60, max: 5 },
      "/sign-in/email": { window: 60, max: 10 },
      "/email-otp/request-password-reset": { window: 60, max: 5 },
      "/email-otp/request-email-change": { window: 60, max: 5 },
    } },
    emailAndPassword: {
      enabled: true, minPasswordLength: 12, maxPasswordLength: 128, requireEmailVerification: true,
      autoSignIn: false, revokeSessionsOnPasswordReset: true,
    },
    emailVerification: { sendOnSignUp: true },
    user: {
      additionalFields: { platformRole: { type: "string", input: false, required: false, defaultValue: "member" } },
      deleteUser: { enabled: true },
    },
    plugins: [
      accountSessionManagement(database),
      accountProtection(async (headers, password, factor) => {
        await auth.api.verifyPassword({ headers, body: { password } });
        if (!factor) return;
        const body = { code: factor.code };
        if (factor.recovery) await auth.api.verifyBackupCode({ headers, body });
        else await auth.api.verifyTOTP({ headers, body });
      }, (email, code) => sendCode(email, "Confirm your new Usebydev email", code, true)),
      emailOTP({
        overrideDefaultEmailVerification: true, expiresIn: 600, allowedAttempts: 5, storeOTP: "hashed",
        disableSignUp: true, changeEmail: { enabled: true, verifyCurrentEmail: true },
        async sendVerificationOTP({ email, otp, type }, ctx) {
          if (type === "sign-in") return;
          const subject = type === "forget-password" ? "Reset your Usebydev password" : type === "change-email"
            ? "Confirm your new Usebydev email" : "Verify your Usebydev email";
          const currentInbox = type === "email-verification" && ctx?.headers?.get("x-account-purpose") === "change-email";
          try {
            if (type === "change-email") await rememberEmailChange(ctx!, email, otp);
            await sendCode(email, currentInbox ? "Confirm your UseByDev sign-in email change" : subject, otp);
          } catch (error) {
            const status = delivery.getStore();
            if (!status) throw error;
            status.failed = true;
          }
        },
      }),
      twoFactor({ issuer: "Usebydev" }),
      accountAudit(database, (userId, action, previousEmail) => sendNotice(userId, `Usebydev security: ${action}`,
        `${action} on your Usebydev account. If this was unexpected, review your sessions at ${config.baseURL}/settings/security or report it at ${config.baseURL}/settings/support.`, "required", previousEmail)),
      accountNotifications(database),
      accountSupport(database),
      accountLegal(database),
      accountProfile(database),
      accountPrivacy(database),
    ],
  });
  return { auth, database, sendNotice };
}

let ready: Promise<ReturnType<typeof initialiseAuth>> | undefined;

function accountServices() {
  const config = accountConfig();
  if (!config) return;
  ready ??= (async () => {
    const services = initialiseAuth(config);
    const { auth, database } = services;
    try {
      const migration = await getMigrations(auth.options);
      await migration.runMigrations();
      initializeConnections(database);
      initialiseSessionHistory(database);
      initialiseAccountAudit(database);
      initialiseNotifications(database);
      initialiseSupport(database);
      initialiseLegal(database);
      initialiseProfile(database);
      initialisePrivacy(database);
      return services;
    } catch (error) {
      database.close();
      throw error;
    }
  })().catch((error: unknown) => {
    ready = undefined;
    throw error;
  });
  return ready;
}

export async function workspaceDatabase() {
  return (await accountServices())?.database;
}

export async function usebydevAuth() {
  return (await accountServices())?.auth;
}

export async function publicProfile(id: string) {
  const services = await accountServices();
  return services && readPublicProfile(services.database, id);
}

export async function searchPublicProfiles(name: string) {
  const services = await accountServices();
  return services ? findPublicProfiles(services.database, name) : [];
}

export async function mailAvailable() {
  try {
    const database = await workspaceDatabase();
    return !!(database && (accountSender(database) || accountMailConfig()));
  } catch { return false; }
}

export async function notifyProjectPublished(headers: Headers, title: string) {
  if (!await mailAvailable()) return;
  const services = await accountServices();
  const session = await services?.auth.api.getSession({ headers });
  if (session) await services?.sendNotice(session.user.id, "Website published on Usebydev",
    `Your website “${title}” was published. You can manage it from your Usebydev project.`, "project");
}
