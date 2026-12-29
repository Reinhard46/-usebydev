import type { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";

type Fields = Record<string, string>;
type Result = {
  id?: string;
  active?: boolean;
  currency?: string;
  unit_amount?: number | null;
  recurring?: {interval?: string; interval_count?: number; usage_type?: string};
  type?: string;
  livemode?: boolean;
  has_more?: boolean;
  data?: (Result & { status?: string; customer?: string; mode?: string; client_reference_id?: string })[];
  url?: string;
};
export type RequestStripe = (path: string, fields?: Fields, idempotency?: string) => Promise<Result>;

export function testPrice(value: string | undefined, mode: string | undefined, healthy: boolean) {
  return healthy && mode === "test" && value && /^price_[a-zA-Z0-9]{1,128}$/.test(value) ? value : undefined;
}

function destination(value: Result, host: string) {
  if (value.livemode !== false || !value.url) throw new Error();
  const url = new URL(value.url);
  if (url.origin !== "https://" + host || url.username || url.password) throw new Error();
  return url.href;
}

function listing(items: Result, customer: string) {
  if (items.has_more !== false || !Array.isArray(items.data) ||
      items.data.some(item => item.livemode !== false || item.customer !== customer)) throw new Error();
  return items.data;
}

// Only display a concrete, licensed price in supported two-decimal currencies.
// Never substitute a made-up price for usage-based, custom or tiered subscriptions.
export function priceLabel(plan: Result) {
  const currency = plan.currency?.toUpperCase();
  const amount = plan.unit_amount;
  const interval = plan.recurring?.interval;
  const count = plan.recurring?.interval_count;
  if (!currency || !["GBP","EUR","USD"].includes(currency) || typeof amount !== "number" ||
      !Number.isSafeInteger(amount) || amount < 0 || !interval || !["day","week","month","year"].includes(interval) ||
      !count || !Number.isSafeInteger(count) || count < 1 || plan.recurring?.usage_type !== "licensed") return;
  const money = new Intl.NumberFormat("en-GB", { style:"currency",currency }).format(amount / 100);
  return money + (count === 1 ? " per " + interval : " every " + count + " " + interval + "s");
}

// Only the owner can run a sandbox rehearsal. The account's real plan never changes.
export async function trialBilling(db: DatabaseSync, owner: string, price: string, back: string,
                                   request: RequestStripe, start: boolean) {
  const plan = await request("prices/" + price);
  if (plan.id !== price || plan.livemode !== false || plan.active !== true || plan.type !== "recurring") throw new Error();
  const label = priceLabel(plan);
  const summary = label ? { priceLabel: label } : {};
  db.exec("CREATE TABLE IF NOT EXISTS billing_sandbox (owner TEXT PRIMARY KEY, reference TEXT UNIQUE NOT NULL, customer TEXT UNIQUE)");
  if (start) db.prepare("INSERT OR IGNORE INTO billing_sandbox(owner,reference) VALUES(?,?)").run(owner, randomUUID());
  const row = db.prepare("SELECT reference, customer FROM billing_sandbox WHERE owner=?").get(owner);
  if (!row) return {state:"ready", ...summary};
  const reference = String(row.reference);
  let customer = row.customer ? String(row.customer) : undefined;
  if (!customer) {
    if (!start) return {state:"ready", ...summary};
    const created = await request("customers", { "metadata[usebydev]":reference }, "customer-" + reference);
    if (!created.id || created.livemode !== false || !/^cus_[a-zA-Z0-9]+$/.test(created.id)) throw new Error();
    db.prepare("UPDATE billing_sandbox SET customer=? WHERE owner=? AND customer IS NULL").run(created.id,owner);
    customer = String(db.prepare("SELECT customer FROM billing_sandbox WHERE owner=?").get(owner)!.customer);
  }
  const filter = "customer=" + encodeURIComponent(customer) + "&limit=100";
  const subscriptions = listing(await request("subscriptions?status=all&" + filter),customer);
  const record = subscriptions.find(item => item.status !== "canceled" && item.status !== "incomplete_expired");
  if (record) {
    const state = record.status === "active" || record.status === "trialing" ? "active" : "review";
    if (!start) return { state, ...summary };
    const portal = await request("billing_portal/sessions",{ customer, return_url:back });
    return { state, url:destination(portal,"billing.stripe.com") };
  }
  if (!start) return {state:"ready", ...summary};
  const sessions = listing(await request("checkout/sessions?status=open&" + filter),customer);
  const previous = sessions.find(item => item.mode === "subscription");
  if (previous && previous.client_reference_id !== reference + "-" + price) throw new Error();
  const checkout = previous ?? await request("checkout/sessions",{
    mode:"subscription", customer, client_reference_id:reference + "-" + price,
    "line_items[0][price]":price, "line_items[0][quantity]":"1", success_url:back, cancel_url:back,
  }, "checkout-" + reference + "-" + price + "-" + Math.floor(Date.now()/1800000));
  return {state:"ready",url:destination(checkout,"checkout.stripe.com")};
}
