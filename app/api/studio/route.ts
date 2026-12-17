import { usebydevAuth, workspaceDatabase } from "../../auth/server";
import { accountConfig } from "../../auth/config";
import { platformOwnerRole } from "../../auth/platform-role";
import { identifier, Issue, record } from "../../studio/model";
import { adminReport, backup, backupHistory, gallery, getBackup, history, initialize, leads, like, limit, listBackups, listSites, team, updateSite, usage } from "../../studio/database";

export const runtime = "nodejs";

function response(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function read(request: Request) {
  const max = 6 * 1024 * 1024 + 4096;
  if (!request.body || Number(request.headers.get("content-length")) > max) throw new Issue("Request too large.",413);
  const reader = request.body.getReader();
  let size = 0, text = "";
  const decoder = new TextDecoder();
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    if ((size += part.value.byteLength) > max) { await reader.cancel(); throw new Issue("Request too large.",413); }
    text += decoder.decode(part.value,{stream:true});
  }
  try { return record(JSON.parse(text+decoder.decode())); }
  catch { throw new Issue("Invalid request."); }
}

// The account hint catches a tab left open across a login change. Authority always comes from the session.
export async function POST(request: Request) {
  try {
    const config = accountConfig();
    if (!config) throw new Issue("Accounts are unavailable.",503);
    if (request.headers.get("origin") !== config.baseURL || request.headers.get("content-type")?.split(";")[0] !== "application/json")
      throw new Issue("Open Build from UseByDev.",403);
    const auth = await usebydevAuth();
    const session = await auth?.api.getSession({ headers: request.headers });
    if (!session) throw new Issue("Sign in again to continue.",401);
    const actor = session.user.id;
    if (request.headers.get("X-Workspace-Account") !== encodeURIComponent(actor))
      throw new Issue("This account has changed. Reopen Build.",403);
    const store = await workspaceDatabase();
    if (!store) throw new Issue("Storage is unavailable.",503);
    const db = initialize(store);
    limit(db,"account:"+actor,180,60000);
    const data = await read(request);
    const admin = session.user.platformRole === platformOwnerRole;
    switch (data.action) {
      case "accountCopies":
        return response({ designs:listSites(db,actor), backups:listBackups(db,actor) });
      case "overview":
        return response({ designs:listSites(db,actor), backups:listBackups(db,actor), usage:usage(db,actor), gallery:gallery(db,actor), admin });
      case "admin": case "followup":
        if (!admin) throw new Issue("Owner access required.",403);
        return response(adminReport(db,typeof data.filter==="string"?data.filter:"",data.action==="followup"?data:undefined));
      case "backup": return response(backup(db,actor,data));
      case "backupHistory": return response(backupHistory(db,actor,identifier(data.id)));
      case "download": return response(getBackup(db,actor,identifier(data.id),Number(data.version)));
      case "history": return response(history(db,actor,identifier(data.id)));
      case "members": case "share":
        return response(team(db,actor,identifier(data.id),data.action==="share" ? data : undefined));
      case "inbox": case "status":
        return response(leads(db,actor,identifier(data.id),data.action==="status" ? data : undefined));
      case "like":
        like(db,actor,identifier(data.id),data.liked===true);
        return response(gallery(db,actor));
      case "publish": case "list": case "unpublish": case "save": case "restore": case "create":
        if ((data.action==="publish" || data.action==="list") && !session.user.emailVerified)
          throw new Issue("Verify your email before publishing.",403);
        return response(updateSite(db,actor,data));
      default: throw new Issue("Unknown action.");
    }
  } catch (e) {
    return e instanceof Issue ? response({error:e.message},e.status)
      : response({error:"Account storage is temporarily unavailable. Please retry."},503);
  }
}
