import type { NextRequest } from "next/server";
import { accountConfig } from "../../../auth/config";
import { workspaceDatabase } from "../../../auth/server";
import { Problem, throttle } from "../../../connections/store";
import { readBytes } from "../../../connections/body";
import { githubActor } from "../../../github/access";
import { githubConfig } from "../../../github/configuration";
import { githubSession, sessionCookieName } from "../../../github/connection";
import { repositoryClient } from "../../../github/push";

export const runtime = "nodejs";

function json(value: object, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  try {
    const origin = accountConfig()?.baseURL;
    if (!origin || request.headers.get("origin") !== origin || request.headers.get("content-type") !== "application/json")
      return json({error:"Open your project on UseByDev to continue."},403);
    const actor = await githubActor(request.headers);
    const db = await workspaceDatabase();
    if (!actor || !db) return json({error:"Sign in with a verified UseByDev account."},401);
    const config = await githubConfig();
    if (!config || config.origin !== origin) return json({error:"The platform owner needs to set up GitHub in Admin."},503);
    const token = githubSession(config, request.cookies.get(sessionCookieName(config))?.value, actor.session);
    if (!token) return json({error:"Connect GitHub first, then choose a repository."},401);
    throttle(db, "github-push:" + actor.id, 20);
    const bytes = await readBytes(request, 1_500_000);
    const input = JSON.parse(bytes.toString("utf8"));
    if (!input || typeof input.project !== "string" || input.user !== actor.id || !["review","push"].includes(input.action))
      return json({error:"Reopen the project in your current account."},403);
    const client = repositoryClient(token, input.repository, input.project,
      AbortSignal.any([request.signal, AbortSignal.timeout(45_000)]));
    if (input.action === "review") return json({target:await client.preview()});
    return json(await client.push(input.target, input.files));
  } catch (error) {
    if (error instanceof Problem) return json({error:error.message},error.status);
    return json({error:"Couldn't confirm the GitHub update. Check the branch before trying again."},502);
  }
}
