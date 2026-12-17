import { accountConfig } from "../../../auth/config";
import { mailAvailable, usebydevAuth, withEmailChangeDelivery } from "../../../auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };
const needsMail = new Set(["/sign-up/email", "/email-otp/send-verification-otp", "/email-otp/request-password-reset", "/email-otp/request-email-change"]);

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
  const path = url.pathname.slice("/api/auth".length);
  const config = accountConfig();
  const configured = Boolean(config);
  const mail = configured && (path === "/availability" || needsMail.has(path)) && await mailAvailable();
  if (request.method === "GET" && path === "/availability") return Response.json({ configured, mail }, { headers: noStore });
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
    if (path === "/email-otp/request-email-change" || currentInbox) {
      return await withEmailChangeDelivery(() => auth!.handler(request));
    }
    return await auth!.handler(request);
  } catch {
    console.error("The Usebydev account service could not handle a request.");
    return Response.json({ message: "The account service is temporarily unavailable." }, { status: 503, headers: noStore });
  }
}

export { handle as GET, handle as POST };
