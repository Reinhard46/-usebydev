import { openAIKeyError } from "../../../connections/openai-key";
import { accountConfig } from "../../../auth/config";
import { usebydevAuth, workspaceDatabase } from "../../../auth/server";
import { isPlatformOwner } from "../../../auth/platform-owner";
import { readBytes } from "../../../connections/body";
import { chat, deliver, probe } from "../../../connections/providers";
import { connection, Problem, recordCheck, save, stale, throttle, type Credentials } from "../../../connections/store";
import { isProvider, type Snapshot } from "../../../connections/types";

export const runtime = "nodejs";
const json = (body: object, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: Request) {
  try {
    const config = accountConfig();
    if (!config) throw new Problem("Account service unavailable.",503);
    if (request.headers.get("origin") !== config.baseURL || request.headers.get("content-type")?.split(";")[0] !== "application/json")
      throw new Problem("Open Settings in UseByDev.",403);
    const auth = await usebydevAuth();
    const db = await workspaceDatabase();
    if (!auth || !db) throw new Problem("Account service unavailable.",503);
    const session = await auth.api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
    if (!session) throw new Problem("Sign in again.",401);
    const actor = session.user.id;
    function authorize() {
      if (!isPlatformOwner(db!, actor) || request.headers.get("X-Workspace-Account") !== encodeURIComponent(actor))
        throw new Problem("Platform owner access required.",403);
    }
    authorize();
    throttle(db, "requests:" + actor, 120);
    let input: Record<string, unknown>;
    const bytes = await readBytes(request,16384);
    try {
      input = JSON.parse(bytes.toString("utf8"));
      if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error();
    } catch { throw new Problem("Invalid request."); }

    const field = (name: string, max: number) => {
      const raw = input[name];
      if (typeof raw !== "string" || raw.length > max || !raw.trim()) throw new Problem("Check the required fields.");
      return name === "password" ? raw : raw.trim();
    };
    const snapshot = (): Snapshot => ({
      baseURL: config.baseURL,
      providers: { senditto: connection(db,"senditto").state, openai: connection(db,"openai").state,
        stripe: connection(db,"stripe").state },
    });
    const { action, provider: id } = input;
    if (action === "status") return json(snapshot());
    if (!isProvider(id)) throw new Problem("Unknown provider.");
    const { state, value } = connection(db,id);
    const revision = state.revision;
    if (revision !== input.revision) stale();
    const started = Date.now();
    throttle(db, "actions:" + actor, 40);
    if (["connect","disconnect","signing","accountMail"].includes(String(action))) {
      const password = field("password",128);
      if (id === "openai" && action === "connect") {
        const issue = openAIKeyError(field("key",1024),password);
        if (issue) throw new Problem(issue,422);
      }
      throttle(db,"verify:" + actor,10);
      try {
        await auth.api.verifyPassword({ headers: request.headers, body: { password } });
        if (session.user.twoFactorEnabled) {
          const code = field("code",6);
          await auth.api.verifyTOTP({ headers: request.headers, body: { code } });
        }
      } catch { throw new Problem("Check your owner password and authentication code.",422); }
      authorize();
    }

    const signingSecret = () => {
      const signing = field("signing",512);
      if (!/^whsec_[!-~]{12,}$/.test(signing)) throw new Problem("Check the webhook signing secret.");
      return signing;
    };
    if (action === "connect") {
      const key = field("key",1024);
      if (!/^[!-~]{12,1024}$/.test(key)) throw new Problem("Enter a valid provider key.");
      const candidate: Credentials = { key };
      if (id === "openai") candidate.model = value?.model;
      if (id === "senditto") candidate.sender = input.sender ? field("sender",254) : value?.sender;
      if (id === "stripe") {
        candidate.publishable = field("publishable",512);
        if (input.signing) candidate.signing = signingSecret();
      }
      const verified = await probe(id,candidate);
      authorize();
      save(db,id,revision,verified,{ tested:true, resetHook:true });
      return json({ ...snapshot(), message: "Connected. The provider accepted the key." });
    }
    if (!value) throw new Problem("Connect this provider first.");

    if (action === "disconnect") {
      save(db,id,revision);
      return json({ ...snapshot(), message: "Disconnected. Saved credentials removed." });
    }
    if (action === "signing" && id !== "openai") {
      save(db,id,revision,{ ...value, signing: signingSecret() },{ resetHook:true });
      return json({ ...snapshot(), message: "Signing secret saved. Waiting for a verified event." });
    }
    if (action === "test") {
      let tested: Credentials;
      try { tested = await probe(id,value); }
      catch (error) {
        recordCheck(db,id,revision,started,false);
        throw error;
      }
      authorize();
      if (JSON.stringify(tested.models) !== JSON.stringify(value.models))
        save(db,id,revision,tested,{ tested:true });
      else recordCheck(db,id,revision,started,true);
      return json({ ...snapshot(), message: "Connection verified." });
    }
    if (id === "openai" && action === "model") {
      const model = field("model",90);
      if (!value.models?.includes(model)) throw new Problem("Refresh the model list.");
      save(db,id,revision,{ ...value, model });
      return json({ ...snapshot(), message: "Default model saved." });
    }
    if (id === "openai" && action === "chat") {
      throttle(db,"chat:" + actor,10);
      const reply = await chat(value,field("message",2000));
      authorize();
      recordCheck(db,id,revision,started,true);
      return json({ ...snapshot(), reply });
    }
    if (id === "senditto" && action === "accountMail") {
      if (!value.testedMail) throw new Problem("Queue a test email first.");
      save(db,id,revision,{ ...value, delivering: !value.delivering });
      return json({ ...snapshot(), message: value.delivering ? "Account email switched off." : "Account email enabled." });
    }
    if (id === "senditto" && action === "email") {
      throttle(db,"email:" + actor,5);
      const requestId = field("requestId",36);
      if (!/^[a-f0-9-]{36}$/.test(requestId)) throw new Problem("Reopen Senditto.");
      await deliver(value,field("to",254),field("subject",160),field("message",4000),requestId);
      authorize();
      if (!value.testedMail) save(db,id,revision,{ ...value, testedMail: true },{ tested:true });
      else recordCheck(db,id,revision,started,true);
      return json({ ...snapshot(), message: "Email queued. Check your inbox." });
    }
    throw new Problem("Unknown action.");
  } catch (error) {
    return error instanceof Problem ? json({ message: error.message },error.status) :
      json({ message: "Couldn’t access the connection. Retry or check server encryption." },503);
  }
}
