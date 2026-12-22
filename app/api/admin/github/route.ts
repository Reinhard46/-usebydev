import type { NextRequest } from "next/server";
import { accountConfig } from "../../../auth/config";
import { isPlatformOwner } from "../../../auth/platform-owner";
import { workspaceDatabase } from "../../../auth/server";
import { throttle, Problem } from "../../../connections/store";
import { githubActor } from "../../../github/access";
import { authRedirect } from "../../../github/connection";
import { githubConfig } from "../../../github/configuration";
import { beginRegistration, consumeRegistration, convertManifest, manifest, saveRegistration, setupPath } from "../../../github/registration";

export const runtime = "nodejs";

async function owner(request: NextRequest) {
  const actor = await githubActor(request.headers);
  const db = await workspaceDatabase();
  if (db && actor && isPlatformOwner(db, actor.id)) return { db, actor };
}

export async function POST(request: NextRequest) {
  const origin = accountConfig()?.baseURL;
  if (!origin || request.headers.get("origin") !== origin || request.headers.get("content-type") !== "application/json")
    return new Response(null, { status: 403 });
  try {
    const account = await owner(request);
    if (!account) return new Response(null, { status: 403 });
    const { db, actor } = account;
    throttle(db, "github-setup:" + actor.id, 5);
    if (await githubConfig()) return new Response(null, { status: 409 });
    const state = beginRegistration(db, actor.session);
    return Response.json({ state, manifest: manifest(origin) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return new Response(null, { status: error instanceof Problem ? error.status : 503 });
  }
}

export async function GET(request: NextRequest) {
  const origin = accountConfig()?.baseURL;
  if (!origin) return new Response(null, { status: 503 });
  const back = () => authRedirect(new URL(setupPath + "?result=incomplete", origin));
  try {
    const account = await owner(request);
    if (!account || await githubConfig()) return back();
    const { db, actor } = account;
    const params = request.nextUrl.searchParams;
    if (!consumeRegistration(db, actor.session, params.get("state") ?? "")) return back();
    const app = await convertManifest(params.get("code") ?? "", origin);
    if ((await owner(request))?.actor.session !== actor.session || await githubConfig()) return back();
    saveRegistration(db, app);
    return authRedirect(new URL("https://github.com/apps/" + app.github.slug + "/installations/new"));
  } catch {
    return back();
  }
}
