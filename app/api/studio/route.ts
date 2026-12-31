import { after } from "next/server";
import { retryWrite } from "../../admin/deployments/retry";
import { restoreRelease } from "../../admin/deployments/health";
import { monitor } from "../../admin/deployments/monitor";
import { isPlatformOwner } from "../../auth/platform-owner";
import { recordStudioFailure } from "../../admin/deployments/records";
import { usebydevAuth, workspaceDatabase } from "../../auth/server";
import { accountConfig } from "../../auth/config";
import { resources } from "../../studio/resource-store";
import { teamCopies } from "../../studio/team-copies";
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
    const session = await auth?.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
    if (!session) throw new Issue("Sign in again to continue.",401);
    if (!session.user.emailVerified) throw new Issue("Verify your email first.",403);
    const actor = session.user.id;
    if (request.headers.get("X-Workspace-Account") !== encodeURIComponent(actor))
      throw new Issue("This account has changed. Reopen Build.",403);
    const store = await workspaceDatabase();
    if (!store) throw new Issue("Storage is unavailable.",503);
    const db = initialize(store);
    limit(db,"account:"+actor,180,60000);
    const data = await read(request);
    const admin = isPlatformOwner(db, actor);
    switch (data.action) {
      case "restoreRelease": {
        if (!session.user.emailVerified || !isPlatformOwner(db,actor)) throw new Issue("Owner access required.",403);
        if (typeof data.source !== "number" || !Number.isSafeInteger(data.source) ||
            typeof data.current !== "number" || !Number.isSafeInteger(data.current)) throw new Issue("Invalid release.");
        const release = restoreRelease(db, actor, data.source, data.current);
        after(() => monitor(release));
        return response({ restored: true });
      }
      case "teamCopies": case "teamStart": case "teamCopy": case "teamUpdate": case "teamEnd":
        if (!session.user.emailVerified) throw new Issue("Verify your email before using shared projects.", 403);
        if (data.action === "teamStart") limit(db, "team-start:" + actor, 10, 60000);
        return response(teamCopies(db, actor, data));
      case "resources": case "saveResource": case "deleteResource": case "readResource":
        return response(resources(db, actor, data));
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
        try {
          if (data.action !== "publish") return response(updateSite(db,actor,data));
          if (data.retryOf !== undefined && !isPlatformOwner(db,actor)) throw new Issue("Owner access required.",403);
          const id = identifier(data.id);
          let snapshot: { live: number | null; seq: number } | undefined;
          const result = await retryWrite(attempts => {
            if (!snapshot) {
              const row = db.prepare(`SELECT live, (SELECT MAX(seq) FROM deployment_events WHERE studio=s.id) seq
                FROM studio_sites s WHERE id=? AND owner=?`).get(id, actor);
              if (row) snapshot = { live: row.live === null ? null : Number(row.live), seq: Number(row.seq ?? 0) };
            }
            if (!snapshot) throw new Issue("Site unavailable.",404);
            const attempt: NonNullable<Parameters<typeof updateSite>[3]> = { ...snapshot, attempts };
            const design = updateSite(db, actor, data, attempt);
            return { design, release: attempt.release };
          });
          const release = result.value.release;
          if (release !== undefined) after(() => monitor(release));
          return response(result.value.design);
        } catch (error) {
          if (data.action === "publish" && typeof data.id === "string"
            && !(data.retryOf !== undefined && error instanceof Issue && error.status === 409)
            && (!(error instanceof Issue) || error.status === 409 || error.status >= 500)) {
            try { recordStudioFailure(db, actor, data.id, error instanceof Issue && error.status === 409, data.version); }
            catch { /* Preserve the original response if storage is unavailable. */ }
          }
          throw error;
        }
      default: throw new Issue("Unknown action.");
    }
  } catch (e) {
    return e instanceof Issue ? response({error:e.message},e.status)
      : response({error:"Account storage is temporarily unavailable. Please retry."},503);
  }
}
