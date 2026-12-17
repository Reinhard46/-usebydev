import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { connection } from "./store";

function signed(provider: "stripe" | "senditto", raw: Buffer, headers: Headers, secret: string) {
  const header = headers.get(provider === "stripe" ? "stripe-signature" : "x-senditto-signature")
    ?? (provider === "senditto" ? headers.get("senditto-signature") : null);
  if (!header || header.length > 2048) return false;
  const parts = header.split(",").map(x => x.trim());
  const timestamp = parts.find(x => x.startsWith("t="))?.slice(2)
    ?? (provider === "senditto" ? headers.get("x-senditto-timestamp") : null);
  if (!timestamp || !/^\d{10}$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const digest = createHmac("sha256",secret).update(timestamp + ".").update(raw).digest();
  return parts.some(item => {
    if (provider === "stripe" && !item.startsWith("v1=")) return false;
    const signature = item.replace(/^(v1=|sha256=)/,"");
    return /^[0-9a-f]{64}$/i.test(signature) && timingSafeEqual(Buffer.from(signature,"hex"),digest);
  });
}

// Verify delivery only. Do not store payloads or make billing changes.
export function receive(db: DatabaseSync, provider: "stripe" | "senditto", raw: Buffer, headers: Headers) {
  const { value } = connection(db,provider);
  if (!value?.signing || !signed(provider,raw,headers,value.signing)) return false;
  let event;
  try { event = JSON.parse(raw.toString("utf8")); } catch { return false; }
  if (!event || typeof event !== "object" || Array.isArray(event)) return false;
  if (provider === "stripe" && (event.object !== "event" || event.livemode !== (value.mode === "live"))) return false;
  const id = event.id ?? event.eventId ?? event.event_id;
  const digest = createHash("sha256").update(provider).update(typeof id === "string" && id ? id : raw).digest("hex");
  const now = Date.now();
  db.prepare("DELETE FROM provider_delivery WHERE expires < ?").run(now);
  const inserted = db.prepare("INSERT OR IGNORE INTO provider_delivery VALUES (?,?)").run(digest,now+86400000);
  if (inserted.changes) db.prepare("UPDATE provider_connection SET received=? WHERE provider=?").run(now,provider);
  return true;
}
