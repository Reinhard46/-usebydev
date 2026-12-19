import { randomUUID } from "node:crypto";
import { workspaceDatabase } from "../../auth/server";
import { initialize, newLead, publicSite } from "../../studio/database";
import { renderSite } from "../../studio/render";
import { Issue } from "../../studio/model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

function page(body: string,status = 200, version?: number) {
  return new Response(body,{ status, headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    ...(version ? { "X-UseByDev-Version": String(version) } : {}),
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options":"nosniff",
    "Referrer-Policy":"no-referrer",
  } });
}

async function handle(request: Request, context: Context) {
  try {
    const { id }=await context.params;
    const database=await workspaceDatabase();
    if (!database) return page("Site unavailable.",503);
    const db=initialize(database);
    const live=publicSite(db,id);
    if (!live) return page("Site unavailable.",404);
    const received=request.method==="POST";
    if (received) {
      if (request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded" ||
        !request.headers.has("content-length") || Number(request.headers.get("content-length"))>32768)
        return page("Please check your enquiry and try again.",400);
      const fields=Object.fromEntries(new URLSearchParams(await request.text()));
      try {
        newLead(db,id,fields);
      } catch (error) {
        const key=/^[a-z0-9_-]{1,128}$/i.test(fields.request ?? "") ? fields.request : randomUUID();
        return page(renderSite(live.site,{request:key,retry:fields}),error instanceof Issue ? error.status : 503);
      }
    }
    return page(renderSite(live.site,{request:randomUUID(),received}),200,live.version);
  } catch(e) {
    if (e instanceof Issue) return page("Please check your details or try again later.",e.status);
    return page("This page is temporarily unavailable.",503);
  }
}
export {handle as GET, handle as POST};
