import { usebydevAuth, workspaceDatabase } from "../../../auth/server";
import { isPlatformOwner } from "../../../auth/platform-owner";
import { initialize } from "../../../studio/database";
import { publishedSiteIds } from "../../../projects/site-publication";
import { deploymentRows } from "../../../admin/deployments/records";

export const runtime = "nodejs";

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  try {
    if (request.headers.get("sec-fetch-site") === "cross-site") return reply({}, 403);
    const auth = await usebydevAuth();
    const db = await workspaceDatabase();
    if (!auth || !db) return reply({}, 503);
    const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
    if (!session) return reply({}, 401);
    if (!isPlatformOwner(db, session.user.id)) return reply({}, 403);
    const published = await publishedSiteIds();
    return reply({ account: session.user.id, deployments: deploymentRows(initialize(db), published, session.user.id) });
  } catch {
    return reply({}, 503);
  }
}
