import { workspaceDatabase } from "../../../auth/server";
import { readBytes } from "../../../connections/body";
import { receive } from "../../../connections/hooks";
import { Problem } from "../../../connections/store";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (provider !== "senditto" && provider !== "stripe") return new Response(null,{ status:404 });
  try {
    const raw = await readBytes(request,512 * 1024);
    const db = await workspaceDatabase();
    if (!db) return new Response(null,{ status:503 });
    db.exec("BEGIN IMMEDIATE");
    try {
      const accepted = receive(db,provider,raw,request.headers);
      db.exec("COMMIT");
      return new Response(null,{ status:accepted ? 204 : 400 });
    } catch {
      db.exec("ROLLBACK");
      return new Response(null,{ status:503 });
    }
  } catch (error) {
    return new Response(null,{ status:error instanceof Problem ? error.status : 503 });
  }
}
