import { githubActor } from "../../../github/access";
import { githubConfig } from "../../../github/configuration";
import type { NextRequest } from "next/server";
import {
  attemptSeconds, authRedirect, createAttempt, githubCookieOptions, githubSession, pickerPath,
  sessionCookieName, validProjectId,
} from "../../../github/connection";

export async function GET(request: NextRequest) {
  const projectId = request.nextUrl.searchParams.get("project");
  const config = await githubConfig();
  const actor = await githubActor(request.headers);
  if (!actor) return Response.json({ error: "Sign in with a verified account." }, {
    status: 401, headers: { "Cache-Control": "private, no-store" },
  });
  if (!validProjectId(projectId)) return new Response("Open a project before connecting GitHub.", { status: 400 });
  const sourceControl = request.nextUrl.searchParams.get("source") === "source-control";
  const destination = pickerPath(projectId, sourceControl);
  if (!config) return authRedirect(destination);

  const session = request.cookies.get(sessionCookieName(config))?.value;
  if (request.nextUrl.searchParams.get("choose") !== "1" && githubSession(config, session, actor.session)) {
    return authRedirect(new URL(destination, config.origin));
  }
  const attempt = createAttempt(config, projectId, sourceControl, actor.session);
  const response = authRedirect(attempt.url);
  response.cookies.set(attempt.name, attempt.cookie, githubCookieOptions(config, attemptSeconds, "/api/github/callback"));
  return response;
}
