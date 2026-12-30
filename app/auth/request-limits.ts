import { createHmac } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

// Independent of client IP. The email is never stored in the limit table.
export function initialiseRequestLimits(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workspace_auth_limits (
      bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS workspace_auth_limits_expiry ON workspace_auth_limits(expires_at);
  `);
}

const rules = new Map<string, [string, number, number]>([
  ["/sign-in/email", ["login", 10, 60]],
  ["/sign-up/email", ["registration", 5, 300]],
  ["/request-password-reset", ["recovery", 4, 600]],
  ["/email-otp/request-password-reset", ["recovery", 4, 600]],
  ["/email-otp/send-verification-otp", ["verification", 5, 600]],
  ["/email-otp/verify-email", ["verify", 10, 300]],
  ["/email-otp/reset-password", ["reset", 10, 300]],
]);

export function limitAccountRequest(db: DatabaseSync, secret: string, path: string, body: unknown, now = Date.now()) {
  const rule = rules.get(path);
  if (!rule || !body || typeof body !== "object" || !("email" in body) || typeof body.email !== "string") return 0;
  const address = body.email.trim().toLowerCase();
  if (!address || address.length > 254) return 0;
  const [purpose, max, seconds] = rule;
  const bucket = createHmac("sha256", secret).update("workspace-auth/" + purpose + "/" + address).digest("hex");
  db.prepare("DELETE FROM workspace_auth_limits WHERE expires_at <= ?").run(now);
  const row = db.prepare(`
    INSERT INTO workspace_auth_limits (bucket, attempts, expires_at) VALUES (?, 1, ?)
    ON CONFLICT(bucket) DO UPDATE SET attempts = attempts + 1
    RETURNING attempts, expires_at
  `).get(bucket, now + seconds * 1000)!;
  return Number(row.attempts) > max ? Math.max(1, Math.ceil((Number(row.expires_at) - now) / 1000)) : 0;
}

export function requiresAccountLimit(path: string) {
  return rules.has(path);
}
