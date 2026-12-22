import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { accountConfig } from "../auth/config";
import type { Provider, State } from "./types";

export class Problem extends Error {
  readonly status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

export type Credentials = {
  github?: import("../github/registration").Registration;
  key: string;
  publishable?: string;
  sender?: string;
  signing?: string;
  mode?: "test" | "live";
  models?: string[];
  model?: string;
  delivering?: boolean;
  testedMail?: boolean;
};

export function initializeConnections(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS provider_connection (
      provider TEXT PRIMARY KEY, revision INTEGER NOT NULL DEFAULT 0,
      sealed BLOB, healthy INTEGER NOT NULL DEFAULT 0, checked INTEGER NOT NULL DEFAULT 0,
      received INTEGER NOT NULL DEFAULT 0
    );
    INSERT OR IGNORE INTO provider_connection(provider) VALUES ('openai'), ('senditto'), ('stripe');
    CREATE TABLE IF NOT EXISTS provider_limit (
      scope TEXT PRIMARY KEY, started INTEGER NOT NULL, count INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS provider_delivery (
      digest TEXT PRIMARY KEY, expires INTEGER NOT NULL
    );
  `);
}

export function throttle(db: DatabaseSync, scope: string, max: number) {
  const now = Date.now();
  db.prepare("DELETE FROM provider_limit WHERE started < ?").run(now - 60000);
  const row = db.prepare(`INSERT INTO provider_limit VALUES (?, ?, 1)
    ON CONFLICT(scope) DO UPDATE SET count=count+1 RETURNING count`).get(scope,now);
  if (Number(row?.count) > max) throw new Problem("Too many attempts. Try again in a minute.",429);
}

// Separate purpose and provider keys from the server's auth signing material.
// A dedicated deployment secret can be set before the first connection.
function encryptionKey(provider: Provider | "github") {
  const source = process.env.USEBYDEV_CONNECTIONS_SECRET ?? accountConfig()?.secret;
  if (!source || source.length < 32) throw new Problem("Server encryption is unavailable.",503);
  return Buffer.from(hkdfSync("sha256",source,"UseByDev/connections/v1",provider,32));
}
export function seal(id: Provider | "github", revision: number, value: Credentials) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm",encryptionKey(id),iv);
  cipher.setAAD(Buffer.from(id + ":" + revision));
  const data = Buffer.concat([cipher.update(JSON.stringify(value),"utf8"),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),data]);
}
export function open(id: Provider | "github", revision: number, sealed: Uint8Array): Credentials {
  const cipher = createDecipheriv("aes-256-gcm",encryptionKey(id),sealed.subarray(0,12));
  cipher.setAAD(Buffer.from(id + ":" + revision));
  cipher.setAuthTag(sealed.subarray(12,28));
  return JSON.parse(Buffer.concat([cipher.update(sealed.subarray(28)),cipher.final()]).toString("utf8"));
}

export function connection(db: DatabaseSync, id: Provider) {
  const row = db.prepare("SELECT * FROM provider_connection WHERE provider = ?").get(id)!;
  const revision = Number(row.revision);
  const value = row.sealed ? open(id,revision,row.sealed as Uint8Array) : undefined;
  const state: State = {
    revision, configured: !!value, healthy: !!row.healthy, checked: Number(row.checked),
    signed: !!value?.signing, received: Number(row.received),
    mode: value?.mode, models: value?.models, model: value?.model, delivering: value?.delivering, testedMail: value?.testedMail,
  };
  return { value, state };
}

export function stale(): never {
  throw new Problem("Another change was saved. Reopen this provider to review it.",409);
}

export function save(db: DatabaseSync, id: Provider, revision: number, value?: Credentials,
  options: { tested?: boolean; resetHook?: boolean } = {}) {
  const sealed = value ? seal(id,revision+1,value) : null;
  const result = db.prepare(`UPDATE provider_connection SET revision = revision + 1, sealed = ?,
    healthy = COALESCE(?,healthy), checked = COALESCE(?,checked), received = CASE WHEN ? THEN 0 ELSE received END
    WHERE provider = ? AND revision = ?`).run(sealed, !value ? 0 : options.tested ? 1 : null,
    !value ? 0 : options.tested ? Date.now() : null, Number(!value || !!options.resetHook),id,revision);
  if (!result.changes) stale();
}

export function recordCheck(db: DatabaseSync, id: Provider, revision: number, started: number, success: boolean) {
  if (!db.prepare(`UPDATE provider_connection SET checked=?,healthy=?
    WHERE provider=? AND revision=? AND checked <= ?`).run(started,Number(success),id,revision,started).changes) stale();
}
