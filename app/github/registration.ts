import { randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { open, seal } from "../connections/store";

export const setupPath = "/admin/api-keys/github";
export const registrationPath = "/api/admin/github";
export type Registration = { clientId: string; slug: string; origin: string; sessionKey: string };

export function manifest(origin: string) {
  return {
    name: "UseByDev " + randomBytes(4).toString("hex"),
    description: "Choose repositories and push saved website files from UseByDev.",
    url: origin, public: false,
    redirect_url: origin + registrationPath,
    callback_urls: [origin + "/api/github/callback"],
    setup_url: origin + "/api/github/connect?project=setup",
    hook_attributes: { active: false, url: origin },
    default_permissions: { contents: "write", metadata: "read" },
    default_events: [],
  };
}

export function registration(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS usebydev_github_app (
    id INTEGER PRIMARY KEY CHECK(id=1), sealed BLOB NOT NULL
  )`);
  const row = db.prepare("SELECT sealed FROM usebydev_github_app WHERE id=1").get();
  if (!row) return;
  const value = open("github", 1, row.sealed as Uint8Array);
  if (!value.github) throw new Error();
  return { ...value.github, clientSecret: value.key };
}

export function beginRegistration(db: DatabaseSync, session: string) {
  db.exec(`CREATE TABLE IF NOT EXISTS usebydev_github_setup (
    session TEXT PRIMARY KEY, state TEXT NOT NULL, expires INTEGER NOT NULL
  )`);
  const state = randomBytes(32).toString("hex");
  db.prepare("DELETE FROM usebydev_github_setup WHERE expires<=?").run(Date.now());
  db.prepare("INSERT OR REPLACE INTO usebydev_github_setup VALUES(?,?,?)")
    .run(session, state, Date.now() + 30 * 60_000);
  return state;
}

export function consumeRegistration(db: DatabaseSync, session: string, state: string) {
  return /^[a-f0-9]{64}$/.test(state) && !!db.prepare(
    "DELETE FROM usebydev_github_setup WHERE session=? AND state=? AND expires>?"
  ).run(session, state, Date.now()).changes;
}

export async function convertManifest(code: string, origin: string) {
  if (!/^[a-zA-Z0-9_-]{1,256}$/.test(code)) throw new Error();
  const response = await fetch("https://api.github.com/app-manifests/" + code + "/conversions", {
    method: "POST", headers: { Accept: "application/vnd.github+json" },
    signal: AbortSignal.timeout(15_000), cache: "no-store", redirect: "error",
  });
  if (!response.ok) throw new Error();
  // Never persist the response object, which also contains an unused signing key.
  const { slug, client_id: clientId, client_secret: key, external_url: home } = await response.json();
  if (typeof slug !== "string" || !/^[a-z0-9-]+$/.test(slug) ||
      typeof clientId !== "string" || !clientId || typeof key !== "string" || !key ||
      new URL(home).origin !== origin) throw new Error();
  return { key, github: { origin, clientId, slug, sessionKey: randomBytes(32).toString("hex") } };
}

export function saveRegistration(db: DatabaseSync, value: Awaited<ReturnType<typeof convertManifest>>) {
  db.prepare("INSERT INTO usebydev_github_app(id,sealed) VALUES(1,?)").run(seal("github", 1, value));
}
