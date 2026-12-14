import type { NextRequest } from "next/server";
import {
  attemptSeconds, authRedirect, createAttempt, githubConfig, githubCookieOptions, githubSession, pickerPath,
  sessionCookieName, validProjectId,
} from "../../../github/connection";

export function GET(request: NextRequest) {
  const projectId = request.nextUrl.searchParams.get("project");
  const config = githubConfig();
  if (!validProjectId(projectId)) return new Response("Open a project before connecting GitHub.", { status: 400 });
  const sourceControl = request.nextUrl.searchParams.get("source") === "source-control";
  const destination = pickerPath(projectId, sourceControl);
  if (!config) return authRedirect(destination);

  const session = request.cookies.get(sessionCookieName(config))?.value;
  if (request.nextUrl.searchParams.get("choose") !== "1" && githubSession(config, session)) {
    return authRedirect(new URL(destination, config.origin));
  }
  const attempt = createAttempt(config, projectId, sourceControl);
  const response = authRedirect(attempt.url);
  response.cookies.set(attempt.name, attempt.cookie, githubCookieOptions(config, attemptSeconds, "/api/github/callback"));
  return response;
}
