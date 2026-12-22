import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

const callbackPath = "/api/github/callback";
export const sessionSeconds = 8 * 60 * 60;
export const attemptSeconds = 10 * 60;

export function githubConfig(record?: import("./registration").Registration & {clientSecret: string}) {
  const clientId = record?.clientId ?? process.env.USEBYDEV_GITHUB_CLIENT_ID;
  const clientSecret = record?.clientSecret ?? process.env.USEBYDEV_GITHUB_CLIENT_SECRET;
  const slug = record?.slug ?? process.env.USEBYDEV_GITHUB_APP_SLUG;
  const origin = record?.origin ?? process.env.USEBYDEV_GITHUB_ORIGIN;
  const sessionKey = record?.sessionKey ?? process.env.USEBYDEV_GITHUB_SESSION_KEY;
  if (!clientId || !clientSecret || !slug || !/^[a-z\d-]+$/.test(slug)
    || !origin || !sessionKey || !/^[a-f\d]{64}$/i.test(sessionKey)) return;

  const url = URL.parse(origin);
  if (!url || url.origin !== origin || (url.protocol !== "https:"
    && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))) return;
  return { clientId, clientSecret, slug, origin, secure: url.protocol === "https:",
    callback: new URL(callbackPath, url).href, key: Buffer.from(sessionKey, "hex") };
}

type Config = NonNullable<ReturnType<typeof githubConfig>>;
type Attempt = { actor?: string; projectId: string; verifier: string; expiresAt: number; sourceControl: boolean };
type Session = { actor?: string; accessToken: string; expiresAt: number };

export function validProjectId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z\d_-]{1,128}$/i.test(value);
}

export function pickerPath(projectId: string, sourceControl = false) {
  if (projectId === "setup") return "/admin/api-keys/github";
  return sourceControl ? `/settings/source-control?githubProject=${encodeURIComponent(projectId)}` : `/projects/${projectId}/github`;
}

export function githubConnectPath(projectId: string, chooseAccount = false) {
  const params = new URLSearchParams({ project: projectId });
  if (chooseAccount) params.set("choose", "1");
  return `/api/github/connect?${params}`;
}

export function authRedirect(location: URL | string) {
  return new NextResponse(null, {
    status: 303,
    headers: { Location: String(location), "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}

export function sessionCookieName(config: Config) {
  return config.secure ? "__Host-usebydev-github" : "usebydev-github";
}

export function githubCookieOptions(config: Config, maxAge: number, path = "/") {
  return { httpOnly: true, secure: config.secure, sameSite: "lax" as const, path, maxAge };
}

export function attemptCookieName(state: string) {
  return `usebydev-github-attempt-${state}`;
}

export function randomOAuthValue() {
  return randomBytes(32).toString("base64url");
}

function seal(config: Config, purpose: string, value: Attempt | Session) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", config.key, iv);
  cipher.setAAD(Buffer.from(purpose));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

function unseal(config: Config, purpose: string, value?: string) {
  if (!value || value.length > 4096) return;
  try {
    const input = Buffer.from(value, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", config.key, input.subarray(0, 12));
    decipher.setAAD(Buffer.from(purpose));
    decipher.setAuthTag(input.subarray(12, 28));
    const data: Record<string, unknown> = JSON.parse(Buffer.concat([decipher.update(input.subarray(28)), decipher.final()]).toString());
    if (typeof data.expiresAt === "number" && data.expiresAt > Date.now()) return data;
  } catch {
    // Expired, damaged or unrecognized cookies are treated as signed out.
  }
}

export function createAttempt(config: Config, projectId: string, sourceControl = false, actor?: string) {
  const state = randomOAuthValue();
  const verifier = randomOAuthValue();
  const url = new URL("https://github.com/login/oauth/authorize");
  url.search = new URLSearchParams({
    client_id: config.clientId, redirect_uri: config.callback, state,
    prompt: "select_account", code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  }).toString();
  const name = attemptCookieName(state);
  return { url, name, cookie: seal(config, name, { projectId, verifier, sourceControl, actor, expiresAt: Date.now() + attemptSeconds * 1000 }) };
}

export function readAttempt(config: Config, state: string, value?: string, actor?: string) {
  const data = unseal(config, attemptCookieName(state), value);
  if (data?.actor === actor && validProjectId(data?.projectId) && typeof data?.verifier === "string") {
    return { projectId: data.projectId, verifier: data.verifier, sourceControl: data.sourceControl === true };
  }
}

export function githubSession(config: Config, value?: string, actor?: string) {
  const data = unseal(config, "github-session", value);
  if (data?.actor === actor && typeof data?.accessToken === "string" && /^ghu_[a-z\d]+$/i.test(data.accessToken)) return data.accessToken;
}

export async function finishAuthorization(config: Config, code: string, verifier: string, actor?: string) {
  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { Accept: "application/json" },
    body: new URLSearchParams({
      client_id: config.clientId, client_secret: config.clientSecret, redirect_uri: config.callback,
      code, code_verifier: verifier,
    }),
  });
  if (!response.ok) return;
  const data = await response.json();
  if (typeof data.access_token !== "string" || !/^ghu_[a-z\d]+$/i.test(data.access_token)) return;
  const expires = Number.isSafeInteger(data.expires_in) ? Math.min(data.expires_in, sessionSeconds) : sessionSeconds;
  if (expires < 1) return;
  return { cookie: seal(config, "github-session", { accessToken: data.access_token, actor, expiresAt: Date.now() + expires * 1000 }), expires };
}
