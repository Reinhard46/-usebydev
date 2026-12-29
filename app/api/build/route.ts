import { recordBuild, tokenCounts } from "./metrics";
import { streamBuild, type Progress } from "./progress";
import { accountConfig } from "../../auth/config";
import { usebydevAuth, workspaceDatabase } from "../../auth/server";
import { readBytes } from "../../connections/body";
import { connection, Problem, throttle } from "../../connections/store";
import { buildResponse, BuildProviderProblem } from "../../connections/providers";
import { options, readInput, readOutput } from "./generate";
import { buildUsage, takeBuild, settleBuild } from "./limits";

export const runtime = "nodejs";

const json = (data: object, status = 200) => Response.json(data, {
  status, headers: { "Cache-Control": "private, no-store" },
});

export async function POST(request: Request) {
  try {
    const config = accountConfig();
    if (!config) return json({ error: "Build is unavailable right now." },503);
    if (request.headers.get("origin") !== config.baseURL ||
        request.headers.get("content-type")?.split(";")[0] !== "application/json")
      return json({ error: "Reload the builder before sending." },403);
    const auth = await usebydevAuth();
    const db = await workspaceDatabase();
    if (!auth || !db) return json({ error: "Build is unavailable right now." },503);
    const account = async () => (await auth.api.getSession({
      headers: request.headers, query: { disableCookieCache: true },
    }))?.user;
    const user = await account();
    if (!user) return json({ error: "Sign in to use AI Build." },401);
    if (!user.emailVerified) return json({ error: "Verify your email to use AI Build." },403);
    if (request.headers.get("x-build-account") !== encodeURIComponent(user.id))
      return json({ error: "Your account changed. Reload the builder." },403);
    const bytes = await readBytes(request, 850_000);
    let body: unknown;
    try { body = JSON.parse(bytes.toString("utf8")); }
    catch { return json({ error: "Send a valid project message." },400); }
    const input = readInput(body);
    const { value, state } = connection(db,"openai");
    if (!value?.model) return json({ error: "OpenAI needs a connected key and a default model in Admin." },503);
    try { throttle(db, "builder:" + user.id, 4); }
    catch (error) {
      if (error instanceof Problem && error.status === 429)
        return json({ error: "Four requests per minute. Try again in a minute." },429);
      throw error;
    }
    if (request.signal.aborted) return json({ error: "Request cancelled." },499);
    const started = Date.now();
    const hold = crypto.randomUUID();
    const remaining = takeBuild(db,user.id,started,hold);
    let usage: ReturnType<typeof tokenCounts>;
    if (remaining === null) return json({ code: "daily_limit", error: buildUsage(db, user.id).platformFull
      ? "Shared AI capacity is full today. Your draft is safe. Try again after midnight UTC."
      : "Daily AI allowance reached. Your draft is safe. Try again after midnight UTC." },429);
    async function run(progress?: Progress, cancel?: AbortSignal) {
      let status = 503;
      try {
        const result = await generate(progress, cancel);
        status = result.status;
        return result;
      } finally {
        settleBuild(db!, hold, status === 200 && !request.signal.aborted && !cancel?.aborted);
        // Observability must never turn a finished build into a failed edit.
        try { recordBuild(db!, started, status, value!.model!, usage); } catch { /* unavailable */ }
      }
    }

    async function generate(progress?: Progress, cancel?: AbortSignal) {
      progress?.("accepted");
      const deadline = AbortSignal.timeout(100_000);
      const lifetime = AbortSignal.any(cancel ? [request.signal, cancel, deadline] : [request.signal, deadline]);
      let result;
      try {
        const editing = input.mode === "project" && input.previous;
        const signal = editing ? AbortSignal.any([lifetime, AbortSignal.timeout(45_000)]) : lifetime;
        result = await buildResponse(value!, options(input), signal, progress, raw => { usage = tokenCounts(raw); });
        progress?.("checking");
      } catch (error) {
        if (error instanceof BuildProviderProblem) return json({ error: error.message },error.status);
        if (error instanceof Problem && error.status === 429)
          return json({ error: "OpenAI reached its quota or rate limit. Try again later." },429);
        if (error instanceof Problem && error.status === 422)
          return json({ error: "OpenAI denied access. Check the key and model in Admin." },502);
        return json({ error: "OpenAI could not finish. Retry or check the selected model in Admin." },502);
      }
      if (lifetime.aborted) return json({error:"The request stopped before completion. Try again."}, 504);
      const current = await account();
      if (!current?.emailVerified || current.id !== user!.id) return json({ error: "Sign in again to continue." },401);
      if (connection(db!,"openai").state.revision !== state.revision)
        return json({ error: "The OpenAI connection changed. Try again." },409);
      try {
        return json({ ...readOutput(result, input.mode, input.previous, input), remaining: buildUsage(db!, user!.id).remaining });
      } catch (error) {
        if (error instanceof Problem && [400,502].includes(error.status)) return json({error:error.message},error.status);
        return json({error:"The response could not be applied. Your project is unchanged. Try again."},502);
      }
    }
    return request.headers.get("accept") === "application/x-ndjson"
      ? streamBuild(run) : await run();
  } catch (error) {
    if (error instanceof Problem && error.status === 413)
      return json({ error: "This request is too large. Try a shorter message." },413);
    if (error instanceof Problem && [400,502].includes(error.status))
      return json({ error: error.message },error.status);
    return json({ error: "Build is unavailable. Try again shortly." },503);
  }
}

export async function GET(request: Request) {
  try {
    const auth = await usebydevAuth();
    const db = await workspaceDatabase();
    if (!auth || !db) return json({}, 503);
    const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
    const user = session?.user;
    if (!user) return json({}, 401);
    if (!user.emailVerified || request.headers.get("x-build-account") !== encodeURIComponent(user.id))
      return json({}, 403);
    return json(buildUsage(db, user.id));
  } catch {
    return json({}, 503);
  }
}
