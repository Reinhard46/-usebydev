import { retryWrite } from "../../admin/deployments/retry";
import { monitor } from "../../admin/deployments/monitor";
import { recordWebsite } from "../../admin/deployments/records";
import { initialize } from "../../studio/database";
import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { accountConfig } from "../../auth/config";
import { platformOwnerRole } from "../../auth/platform-role";
import { notifyProjectPublished, usebydevAuth, workspaceDatabase } from "../../auth/server";
import { siteTitle } from "../../projects/site-content";
import { parsePublishedSite, publicationRevision, publishSite } from "../../projects/site-publication";
import { maxWebsiteCodeBytes } from "../../projects/website-code-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PublishAccess = "allowed" | "sign-in-required" | "owner-required";

async function publishingAccess(request: Request): Promise<PublishAccess> {
  const secret = process.env.USEBYDEV_PUBLISH_PROXY_SECRET;
  const config = accountConfig();
  const loopbackHost = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(request.headers.get("host") ?? "");
  if (!secret && (config?.local || (!config && loopbackHost))) return "allowed";
  if (secret) {
    const supplied = Buffer.from(request.headers.get("x-usebydev-publish-access") ?? "");
    const expected = Buffer.from(secret);
    if (supplied.length === expected.length && timingSafeEqual(supplied, expected)) return "allowed";
  }
  const auth = await usebydevAuth();
  const session = await auth?.api.getSession({ headers: request.headers });
  if (!session) return "sign-in-required";
  return session.user.platformRole === platformOwnerRole ? "allowed" : "owner-required";
}

function denied(access: Exclude<PublishAccess, "allowed">) {
  return Response.json({ error: access === "sign-in-required" ? "Sign in as the platform owner to publish." : "Publishing requires platform owner access." }, {
    status: access === "sign-in-required" ? 401 : 403,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(request: Request) {
  const access = await publishingAccess(request);
  if (access !== "allowed") return denied(access);
  return new Response("Publishing access is ready. Return to your project and choose Publish preview.", {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function logPublication(name: string, id: string | null, failedRevision?: string, retries = 0) {
  try {
    const db = await workspaceDatabase();
    if (db) return recordWebsite(initialize(db), name, id, Date.now(), failedRevision, retries);
  } catch { /* A tracking failure must not change the result of publishing. */ }
}

export async function POST(request: Request) {
  const access = await publishingAccess(request);
  if (access !== "allowed") return denied(access);
  const host = request.headers.get("host");
  const protocol = new URL(request.url).protocol;
  if (!host || request.headers.get("origin") !== `${protocol}//${host}`) {
    return Response.json({ error: "Publish from the project workspace." }, { status: 403 });
  }
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return Response.json({ error: "Website content must be JSON." }, { status: 415 });
  }
  const reader = request.body?.getReader();
  if (!reader) return Response.json({ error: "Website content is missing." }, { status: 400 });

  const decoder = new TextDecoder();
  let bytes = 0;
  let json = "";
  let payload: unknown;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 64 * 1024 + 6 * maxWebsiteCodeBytes) {
        await reader.cancel();
        return Response.json({ error: "Website content is too large." }, { status: 413 });
      }
      json += decoder.decode(value, { stream: true });
    }
    payload = JSON.parse(json + decoder.decode());
  } catch {
    return Response.json({ error: "Website content could not be read." }, { status: 400 });
  }

  const publication = parsePublishedSite(payload);
  if (!publication) return Response.json({ error: "Website content is invalid." }, { status: 400 });
  const name = siteTitle(publication.site);
  let id: string;
  let retries = 0;
  try {
    const result = await retryWrite(() => publishSite(publication));
    id = result.value;
    retries = result.retries;
  } catch {
    await logPublication(name, null, publicationRevision(publication).id);
    return Response.json({ error: "The server could not save this website. Please try again." }, { status: 500 });
  }
  const release = await logPublication(name, id, undefined, retries);
  if (release) after(() => monitor(release));
  after(() => notifyProjectPublished(request.headers, name));
  return Response.json({ id }, { status: 201 });
}
