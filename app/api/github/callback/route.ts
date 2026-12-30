import { githubActor } from "../../../github/access";
import { githubConfig } from "../../../github/configuration";
import type { NextRequest } from "next/server";
import {
  attemptCookieName, authRedirect, finishAuthorization, githubCookieOptions, pickerPath, readAttempt, sessionCookieName,
} from "../../../github/connection";

export async function GET(request: NextRequest) {
  const config = await githubConfig();
  const actor = await githubActor(request.headers);
  if (!actor) return Response.json({ error: "Sign in with a verified account." }, {
    status: 401, headers: { "Cache-Control": "private, no-store" },
  });
  if (!config) return new Response("GitHub connection is awaiting Usebydev setup.", { status: 503 });
  const state = request.nextUrl.searchParams.get("state");
  const name = state && /^[a-z\d_-]{43}$/i.test(state) ? attemptCookieName(state) : undefined;
  const attempt = state && name ? readAttempt(config, state, request.cookies.get(name)?.value, actor.session) : undefined;
  if (!attempt || !name) return new Response("This GitHub connection link expired. Return to your project and try again.",
    { status: 400, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });

  const location = new URL(pickerPath(attempt.projectId, attempt.sourceControl), config.origin);
  const code = request.nextUrl.searchParams.get("code");
  let session;
  if (code && !request.nextUrl.searchParams.has("error")) {
    try {
      session = await finishAuthorization(config, code, attempt.verifier, actor.session);
    } catch {
      // The picker offers a retry when GitHub is unavailable.
    }
  }
  if (!session) location.searchParams.set("result", code ? "failed" : "cancelled");
  const response = authRedirect(location);
  response.cookies.set(name, "", githubCookieOptions(config, 0, "/api/github/callback"));
  if (session) response.cookies.set(sessionCookieName(config), session.cookie, githubCookieOptions(config, session.expires));
  return response;
}
