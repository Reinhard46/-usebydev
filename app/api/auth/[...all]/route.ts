import { readBytes } from "../../../connections/body";
import { Problem } from "../../../connections/store";
import { limitAccountRequest, requiresAccountLimit } from "../../../auth/request-limits";
import { accountConfig, googleAuthConfig } from "../../../auth/config";
import { mailAvailable, usebydevAuth, workspaceDatabase, withEmailChangeDelivery } from "../../../auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };
const needsMail = new Set(["/sign-up/email", "/request-password-reset", "/email-otp/send-verification-otp", "/email-otp/request-password-reset", "/email-otp/request-email-change"]);

async function signOutForm(request: Request, origin: string) {
  if (request.headers.get("origin") !== origin) {
    return Response.json({ message: "Sign out from the Usebydev workspace." }, { status: 403, headers: noStore });
  }

  const auth = await usebydevAuth();
  const result = await auth?.api.signOut({ headers: request.headers, asResponse: true, body: { disableRedirect: true } });
  if (result && !result.ok) return result;

  const headers = new Headers({ ...noStore, Location: "/login?signedOut=1" });
  for (const cookie of result?.headers.getSetCookie() ?? []) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}

async function handle(request: Request) {
  const url = new URL(request.url);
  const path = url.pathname.slice("/api/auth".length).replace(/\/+$/, "");
  const config = accountConfig();
  const configured = Boolean(config);
  const mail = configured && (path === "/availability" || needsMail.has(path)) && await mailAvailable();
  if (request.method === "GET" && path === "/availability") return Response.json({ configured, mail, google: configured && !!googleAuthConfig() }, { headers: noStore });
  if (!configured && request.method === "GET" && path === "/get-session") return Response.json(null, { headers: noStore });
  try {
    if (path === "/sign-out" && request.method === "POST" && request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) {
      return await signOutForm(request, config?.baseURL ?? url.origin);
    }
    if (!configured || (!mail && needsMail.has(path))) {
      return Response.json({ code: "ACCOUNT_SERVICE_UNAVAILABLE", message: configured
        ? "Account email delivery is not connected. This action requires an emailed code." : "Usebydev sign-in is not configured." },
      { status: 503, headers: noStore });
    }
    if (path.startsWith("/reset-password/") || (path === "/reset-password" && url.searchParams.has("token"))) {
      return Response.json({ message: "Open the link in your reset email." }, { status: 400, headers: noStore });
    }
    const limited = requiresAccountLimit(path);
    const credentials = limited || path.startsWith("/two-factor/") ||
      ["/sign-in/social", "/delete-user", "/reset-password", "/change-password",
        "/email-otp/request-email-change", "/email-otp/change-email"].includes(path);
    if (request.method === "POST" && credentials) {
      if (request.headers.get("origin") !== config!.baseURL ||
          request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
        return Response.json({ message: "Use the sign-in page." }, { status: 403, headers: noStore });
      }
      // Bound the actual stream before parsing, even when Content-Length is absent.
      let bytes: Buffer;
      try {
        bytes = await readBytes(request, 16_384);
      } catch (error) {
        return new Response(null, { status: error instanceof Problem ? error.status : 400, headers: noStore });
      }
      request = new Request(request.url, {
        method: request.method, headers: request.headers, signal: request.signal, body: new Uint8Array(bytes),
      });
      const fields: unknown = await request.clone().json().catch(() => null);
      if (!fields || typeof fields !== "object" || Array.isArray(fields)) {
        return Response.json({ message: "Invalid account request." }, { status: 400, headers: noStore });
      }
      if (limited) {
        const db = await workspaceDatabase();
        if (!db) return new Response(null, { status: 503, headers: noStore });
        const wait = limitAccountRequest(db, config!.secret, path, fields);
        if (wait) return Response.json({ code: "TOO_MANY_REQUESTS", message: "Too many attempts. Please try again later." },
          { status: 429, headers: { ...noStore, "Retry-After": String(wait) } });
      }
    }
    if (path === "/delete-user" && request.method === "POST") {
      const body = await request.clone().json().catch(() => null);
      if (typeof body?.password !== "string" || body.password.length < 1 || body.password.length > 128) {
        return Response.json({ message: "Enter your current password to delete this account." }, { status: 400, headers: noStore });
      }
    }
    const auth = await usebydevAuth();
    const currentInbox = path === "/email-otp/send-verification-otp" && request.headers.get("x-account-purpose") === "change-email";
    if (currentInbox) {
      const session = await auth!.api.getSession({ headers: request.headers });
      const body = await request.clone().json().catch(() => null);
      if (!session?.user.email || body?.email !== session.user.email || body?.type !== "email-verification") {
        return Response.json({ message: "Refresh your sign-in details and try again." }, { status: 403, headers: noStore });
      }
    }
    const response = path === "/email-otp/request-email-change" || currentInbox
      ? await withEmailChangeDelivery(() => auth!.handler(request))
      : await auth!.handler(request);
    response.headers.set("Cache-Control", "private, no-store");
    // The browser authenticates with the signed HttpOnly cookie alone.
    if (response.ok && response.headers.get("content-type")?.includes("application/json")) {
      const data = await response.clone().json();
      if (data && typeof data === "object" && ("token" in data || data.session?.token)) {
        delete data.token;
        if (data.session) delete data.session.token;
        const headers = new Headers(response.headers);
        headers.delete("content-length");
        return Response.json(data, { status: response.status, headers });
      }
    }
    return response;
  } catch {
    console.error("The Usebydev account service could not handle a request.");
    return Response.json({ message: "The account service is temporarily unavailable." }, { status: 503, headers: noStore });
  }
}

export { handle as GET, handle as POST };
