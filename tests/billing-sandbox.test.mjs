import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { trialBilling, testPrice, priceLabel } from "../app/api/billing/subscription.ts";

const price = "price_sample";
const back = "https://example.invalid/admin/";
test("the owner billing rehearsal requires a healthy test connection and a price", () => {
  assert.equal(testPrice(price,"live",true),undefined);
  assert.equal(testPrice(price,"test",false),undefined);
  assert.equal(testPrice("../other","test",true),undefined);
  assert.equal(testPrice(price,"test",true),price);
});

function mock() {
  const db = new DatabaseSync(":memory:");
  const customer = "cus_sample";
  const data = {sessions:[],subscriptions:[],created:0,pricesLive:false,wrongHost:false};
  const call = async (path,fields,key) => {
    if (path.startsWith("prices/"))
      return {id:price,livemode:data.pricesLive,active:true,type:"recurring"};
    if (path === "customers") {
      assert.ok(key);
      data.created++;
      return {id:customer,livemode:false};
    }
    if (path.includes("?")) {
      assert.ok(path.includes("customer=" + customer));
      return {data:path.startsWith("subscriptions") ? data.subscriptions : data.sessions,has_more:false};
    }
    assert.equal(fields.customer,customer);
    if (path === "billing_portal/sessions") return {url:"https://billing.stripe.com/",livemode:false};
    assert.equal(path,"checkout/sessions");
    assert.equal(fields.mode,"subscription");
    assert.equal(fields["line_items[0][price]"],price);
    assert.equal(fields.success_url,back);
    assert.ok(key);
    const item = {...fields,livemode:false, url:data.wrongHost ? "https://example.invalid/" : "https://checkout.stripe.com/"};
    data.sessions.push(item);
    return item;
  };
  return {data,db,run:(start=true)=>trialBilling(db,"demo",price,back,call,start)};
}

test("reading the price creates no customer, checkout reuses the existing session",async () => {
  const {data,db,run} = mock();
  assert.deepEqual(await run(false),{state:"ready"});
  assert.equal(data.created,0);
  assert.equal((await run()).url,"https://checkout.stripe.com/");
  assert.deepEqual(await run(),await run());
  assert.equal(data.created,1);
  assert.equal(data.sessions.length,1);
  data.subscriptions.push({customer:"cus_sample",livemode:false,status:"active"});
  assert.deepEqual(await run(false),{state:"active"});
  assert.equal((await run()).url,"https://billing.stripe.com/");
  data.subscriptions[0].status="past_due";
  assert.equal((await run()).state,"review");
  assert.equal(data.sessions.length,1);
  db.close();
});

test("reject live prices, redirects to unexpected sites, and mismatched customer records",async () => {
  const {data,db,run} = mock();
  data.pricesLive = true;
  await assert.rejects(run());
  assert.equal(data.created,0);
  data.pricesLive = false;
  data.wrongHost = true;
  await assert.rejects(run());
  data.subscriptions.push({customer:"cus_other",livemode:false,status:"active"});
  await assert.rejects(run());
  db.close();
});

test("billing displays the configured test interval and never guesses metered or unsupported prices", () => {
  const plan = {unit_amount:1299,currency:"gbp",recurring:{interval:"month",interval_count:1,usage_type:"licensed"}};
  assert.equal(priceLabel(plan),"£12.99 per month");
  assert.equal(priceLabel({...plan,recurring:{...plan.recurring,interval_count:3}}),"£12.99 every 3 months");
  assert.equal(priceLabel({...plan,recurring:{...plan.recurring,usage_type:"metered"}}),undefined);
  assert.equal(priceLabel({...plan,currency:"jpy"}),undefined);
  assert.equal(priceLabel({...plan,unit_amount:null}),undefined);
});
