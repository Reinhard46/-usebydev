import { registerHooks } from "node:module";
import { createHmac, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import test from "node:test";

const resolver = registerHooks({
  resolve(name, context, next) {
    return next(["./store", "../auth/config", "../api/build/progress"].includes(name) ? name + ".ts" : name, context);
  },
});
const { initializeConnections, connection, save, recordCheck, throttle } = await import("../app/connections/store.ts");
const { receive } = await import("../app/connections/hooks.ts");
const { readBytes } = await import("../app/connections/body.ts");
const { accountSender, probe, chat, deliver } = await import("../app/connections/providers.ts");
resolver.deregister();

const sample = () => randomUUID().replaceAll("-", "");
const fails = status => error => error.status === status;
function database(t) {
  const db = new DatabaseSync(":memory:");
  initializeConnections(db);
  t.after(() => db.close());
  return db;
}
process.env.USEBYDEV_CONNECTIONS_SECRET = sample() + sample();

test("connections expose only status and reject tampering, stale writes and stale checks", t => {
  const db = database(t);
  const key = sample();
  const value = { key, signing: sample(), sender: "sample@example.test" };
  save(db,"senditto",0,value,{tested:true});
  const saved = connection(db,"senditto");
  assert.ok(saved.value.key === key && saved.state.healthy && saved.state.signed);
  assert.ok(!JSON.stringify(saved.state).includes(key) && !JSON.stringify(saved.state).includes(value.signing));
  const bytes = Buffer.from(db.prepare("SELECT sealed FROM provider_connection WHERE provider='senditto'").get().sealed);
  assert.ok(!bytes.includes(key) && !bytes.includes(value.signing));
  assert.throws(() => save(db,"senditto",0),fails(409));
  assert.throws(() => recordCheck(db,"senditto",1,saved.state.checked-1,false),fails(409));
  assert.ok(!accountSender(db));
  save(db,"senditto",1,{ ...value, delivering:true });
  assert.ok(accountSender(db)?.key === key);
  db.prepare("UPDATE provider_connection SET sealed=? WHERE provider='senditto'").run(bytes);
  assert.throws(() => connection(db,"senditto"));
  save(db,"senditto",2);
  assert.ok(!connection(db,"senditto").state.configured && !accountSender(db));
});

for (const id of ["stripe","senditto"]) {
  test(id + " verifies the signed body, time, mode and duplicate delivery", t => {
    const db = database(t);
    const signing = sample();
    save(db,id,0,{ key:sample(), signing, mode:"test" });
    const body = Buffer.from(JSON.stringify({ object:"event", id:sample(), livemode:false }));
    const now = Math.floor(Date.now()/1000);
    function headers(timestamp, payload = body) {
      const digest = createHmac("sha256",signing).update(timestamp+".").update(payload).digest("hex");
      return new Headers({ [id === "stripe" ? "stripe-signature" : "x-senditto-signature"]: "t="+timestamp+",v1="+digest });
    }
    assert.ok(!receive(db,id,body,headers(now-600)));
    assert.ok(!receive(db,id,Buffer.concat([body,Buffer.from(" ")]),headers(now)));
    assert.ok(!receive(db,id,body,new Headers()));
    if (id === "stripe") {
      const live = Buffer.from(JSON.stringify({object:"event",livemode:true}));
      assert.ok(!receive(db,id,live,headers(now,live)));
    }
    assert.ok(!connection(db,id).state.received);
    assert.ok(receive(db,id,body,headers(now)));
    assert.ok(receive(db,id,body,headers(now)));
    assert.equal(db.prepare("SELECT count(*) AS n FROM provider_delivery").get().n,1);
    assert.ok(connection(db,id).state.received);
  });
}

test("OpenAI loads text models, preserves a valid selection and uses it in a private test", async t => {
  let sent;
  t.mock.method(globalThis,"fetch",async (url,options) => {
    if (url.endsWith("/models")) return Response.json({data:[
      {id:"gpt-4.1",created:1},{id:"gpt-4o-mini",created:2},{id:"gpt-image-1",created:3},
    ]});
    sent = JSON.parse(options.body);
    return Response.json({output:[{type:"message",content:[{type:"output_text",text:"Yes"}]}]});
  });
  const value = await probe("openai",{key:sample(),model:"gpt-4.1"});
  assert.deepEqual(value.models,["gpt-4o-mini","gpt-4.1"]);
  assert.ok(await chat(value,"Hello") === "Yes" && sent.store === false && sent.model === value.model);
});

test("Stripe rejects mixed modes and checks access without charging", async t => {
  let valid = false;
  t.mock.method(globalThis,"fetch",async (url,options) => {
    valid = url === "https://api.stripe.com/v1/balance" && options.method === "GET" && options.redirect === "error";
    return Response.json({ object:"balance", livemode:false });
  });
  const pair = {key:["sk","test",sample()].join("_"),publishable:["pk","test",sample()].join("_")};
  await assert.rejects(probe("stripe",{...pair,publishable:["pk","live",sample()].join("_")}),fails(400));
  assert.ok(!valid);
  assert.ok((await probe("stripe",pair)).mode==="test" && valid);
});

test("Senditto checks the sender before delivery and uses an idempotency key", async t => {
  const value = {key:sample(),sender:"hello@example.test"};
  let sent = 0;
  t.mock.method(globalThis,"fetch",async (url,options) => {
    if (url.endsWith("/senders")) return Response.json({senders:[{email:value.sender}]});
    if (url.endsWith("/send") && options.headers["Idempotency-Key"] && JSON.parse(options.body).stream==="transactional") sent++;
    return Response.json({message:"queued"},{status:202});
  });
  await probe("senditto",value);
  await assert.rejects(probe("senditto",{...value,sender:"other@example.test"}),fails(422));
  await assert.rejects(deliver(value,"two@example.test","bad\nsubject","text"),fails(400));
  assert.equal(sent,0);
  await deliver(value,"two@example.test","test","body");
  assert.equal(sent,1);
});

test("provider errors stay private and request limits are enforced", async t => {
  const key = sample();
  t.mock.method(globalThis,"fetch",async () => Response.json({message:key},{status:401}));
  await assert.rejects(probe("openai",{key}),e => e.status===422 && !e.message.includes(key));
  const db = database(t);
  throttle(db,"check",1);
  assert.throws(() => throttle(db,"check",1),fails(429));
  await assert.rejects(readBytes(new Request("https://example.test",{method:"POST",body:"12345"}),4),fails(413));
});
