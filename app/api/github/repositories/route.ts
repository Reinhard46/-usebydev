import { githubActor } from "../../../github/access";
import { githubConfig } from "../../../github/configuration";
import type { NextRequest } from "next/server";
import { githubSession, sessionCookieName } from "../../../github/connection";
import { repositoriesForUser } from "../../../github/repositories";
import type { GitHubRepositoryList } from "../../../github/repositories";

function repositoryResponse(data: GitHubRepositoryList, installationUrl?: string) {
  return Response.json({ ...data, installationUrl }, {
    headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}

export async function GET(request: NextRequest) {
  const config = await githubConfig();
  const actor = await githubActor(request.headers);
  if (!actor) return Response.json({ error: "Sign in with a verified account." }, {
    status: 401, headers: { "Cache-Control": "private, no-store" },
  });
  if (!config) return repositoryResponse({ state: "unconfigured" });
  // The settings overview needs availability only. Do not fetch a repository list.
  if (request.nextUrl.searchParams.get("status") === "1") {
    return Response.json({ state: "configured" }, { headers: { "Cache-Control": "no-store" } });
  }

  const token = githubSession(config, request.cookies.get(sessionCookieName(config))?.value, actor.session);
  if (!token) return repositoryResponse({ state: "disconnected" });

  const query = request.nextUrl.searchParams;
  const page = query.get("page");
  const pageNumber = page && /^[1-9]\d{0,5}$/.test(page) ? Number(page) : 1;
  const list = await repositoriesForUser(token, query.get("installation") ?? undefined, pageNumber);
  return repositoryResponse(list, `https://github.com/apps/${config.slug}/installations/new`);
}
