import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { reportCSV, livePath } from "../app/admin/deployments/actions.ts";
import test from "node:test";
import { activity, filterRows, offsetDay } from "../app/admin/deployments/model.ts";
import { deploymentRows, recordStudioFailure, recordWebsite } from "../app/admin/deployments/records.ts";
import { examples } from "../app/studio/model.ts";

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && !specifier.endsWith(".ts")) specifier += ".ts";
    return nextResolve(specifier, context);
  },
});
const { isAdminDestination } = await import("../app/admin/destinations.ts");
const { initialize, updateSite } = await import("../app/studio/database.ts");
const { checkNext, probe, restoreRelease } = await import("../app/admin/deployments/health.ts");
const { retryWrite } = await import("../app/admin/deployments/retry.ts");
hooks.deregister();

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec("CREATE TABLE user (id TEXT PRIMARY KEY); INSERT INTO user VALUES ('owner'),('other')");
  return initialize(db);
}

test("only the exact deployment destination is accepted after sign-in", () => {
  assert.equal(isAdminDestination("/admin/deployments"), true);
  for (const value of ["//admin/deployments", "/admin/deployments/extra", "/admin/deployments?next=/build"]) {
    assert.equal(isAdminDestination(value), false);
  }
});

test("drafts stay private, a failed attempt never replaces a live version, and unpublishing is reflected", t => {
  const db = fixture(t);
  const rows = () => deploymentRows(db, new Set());
  const site = { ...examples.studio, name: "Launch" };
  const run = (action, fields) => updateSite(db, "owner", {action, ...fields});
  const { id, version } = run("create", {request: randomUUID(), site});
  assert.deepEqual(rows(), []);
  run("publish", {id, version});
  const edited = run("save", {id, version, site:{ ...site, name: "Draft changes" }});
  assert.equal(rows()[0].project, "Launch");
  recordStudioFailure(db, "other", id, false);
  assert.equal(rows().length, 1);
  recordStudioFailure(db, "owner", id, true, version);
  assert.equal(rows()[0].version, "v" + version);
  assert.equal(rows()[0].project, "Launch");
  assert.deepEqual(rows().map(item => item.status), ["Failed", "Live"]);
  run("publish", {id, version:edited.version});
  assert.deepEqual(rows().map(item => item.status), ["Live", "Failed", "Previous"]);
  assert.equal(rows()[0].href, "/sites/" + id);
  run("unpublish", {id, version:edited.version});
  assert.deepEqual(rows().map(item => item.status), ["Offline", "Failed", "Previous"]);
  assert.equal(rows().some(item => item.href), false);
});

test("legacy sites have no invented release date, and repeated website publishes keep just one current version", t => {
  const db = fixture(t);
  const id = "a".repeat(32);
  const live = new Set([id]);
  const first = deploymentRows(db, live);
  assert.equal(first.length, 1);
  assert.equal(first[0].at, null);
  const now = Date.now();
  recordWebsite(db, "Field", id, now);
  recordWebsite(db, "Field", id, now + 1);
  recordWebsite(db, "Failed publish", null, now + 2);
  const rows = deploymentRows(db, live);
  assert.deepEqual(rows.map(r => r.status), ["Failed", "Live", "Previous"]);
  assert.equal(rows[1].href, "/published/" + id);
  assert.equal(rows[0].href, undefined);
  assert.equal(deploymentRows(db, new Set())[1].status, "Offline");
  assert.deepEqual(filterRows(rows, "fIeLD", "Website", "", false).map(r => r.status), ["Previous","Live"]);
  assert.equal(filterRows(rows, "", "Studio", "", true).length, 0);
  assert.equal(filterRows(rows, "", "", "Failed", true).length, 1);
});

test("chart boundaries use local calendar days, including the start day and excluding unknown dates", () => {
  const now = new Date(2026, 2, 31, 12).getTime();
  const data = [null, offsetDay(now, -7), offsetDay(now, -6), now].map((at,i) =>
    ({ at, status: i === 3 ? "Failed" : "Live" }));
  for (const [span,expected] of [["7",2],["30",3],["all",4]]) {
    const report = activity(data, span, now);
    assert.equal(report.included.length,expected);
    assert.equal(report.failed,1);
    assert.equal(report.buckets.reduce((n,b) => n+b.success+b.failed,0),Math.min(expected,3));
  }
});

test("only the owner can retry the latest failure once for the reviewed draft", t => {
  const db = fixture(t);
  const site = { ...examples.studio, name: "First" };
  const { id, version } = updateSite(db, "owner", {action:"create", request:randomUUID(), site});
  const rows = (actor = "owner") => deploymentRows(db, new Set(), actor);
  recordStudioFailure(db, "owner", id, false, version);
  const first = rows()[0];
  recordStudioFailure(db, "owner", id, false, version);
  const latest = rows()[0];
  assert.deepEqual(latest.retry, { site:id, version, name:site.name });
  assert.equal(latest.attention, 2);
  assert.equal(rows().filter(row => row.attention).length, 1);
  assert.equal(rows("other")[0].retry, undefined);
  const publish = {action:"publish", id, version, retryOf:latest.id};
  assert.throws(() => updateSite(db, "owner", {...publish, retryOf:first.id}), {status:409});
  assert.throws(() => updateSite(db, "other", publish));
  const edited = updateSite(db, "owner", {action:"save", id, version, site:{ ...site, name:"Latest" }});
  assert.throws(() => updateSite(db, "owner", publish), {status:409});
  assert.equal(rows()[0].retry.name, "Latest");
  const retry = {...publish, version:edited.version};
  updateSite(db, "owner", retry);
  assert.throws(() => updateSite(db, "owner", retry), {status:409});
  assert.equal(rows().length, 3);
  assert.equal(rows().some(r => r.attention || r.retry), false);
  assert.equal(rows().filter(r => r.recovered).length, 2);
});

test("website failures only resolve on a matching published revision", t => {
  const db = fixture(t);
  const a = "a".repeat(32), b = "b".repeat(32);
  recordWebsite(db, "Launch", null, 100, a);
  recordWebsite(db, "Launch", null, 101, a);
  recordWebsite(db, "Launch", b, 102);
  let rows = deploymentRows(db, new Set([b]));
  assert.equal(rows[1].attention, 2);
  assert.equal(rows[1].retry, undefined);
  recordWebsite(db, "Launch", a, 103);
  rows = deploymentRows(db, new Set([a,b]));
  assert.equal(rows.some(row => row.attention), false);
  assert.equal(rows.filter(row => row.recovered).length, 2);
});

test("reports quote spreadsheet fields and expose only valid current links", () => {
  const item = { id:"sample", version:"v1", status:"Live", project:'  =x,"y"', target:"Studio", at:0, href:"/sites/sample" };
  const csv = reportCSV([item]);
  assert.ok(csv.includes(`"'${item.project.replaceAll('"','""')}"`));
  assert.equal(livePath(item), "/sites/sample");
  assert.equal(livePath({...item,status:"Offline"}), null);
  assert.equal(livePath({...item,href:"//example.invalid"}), null);
  assert.equal(livePath({...item,href:"/sites/../admin"}), null);
});

function rollout(t) {
  const db = fixture(t);
  const site = { ...examples.studio, name: "Verified" };
  const run = (action, data) => updateSite(db, "owner", { action, ...data });
  const { id, version } = run("create", { request:randomUUID(), site });
  run("publish", {id,version});
  const rows = (actor="owner") => deploymentRows(db, new Set(), actor);
  const advance = () => {
    const draft = run("save", {id, version, site:{...site, name:"New draft"}});
    run("publish", {id,version:draft.version});
  };
  return {db, id, rows, advance, run};
}

test("verified Studio restore switches only the public copy and rejects stale or foreign requests", async t => {
  const {db,id,rows,advance,run} = rollout(t);
  const now = Date.now()+1000;
  await checkNext(db, async () => null, now);
  assert.equal(rows()[0].health.status, "healthy");
  advance();
  const {source,current} = rows()[0].restore;
  assert.equal(rows("other")[0].restore, undefined);
  assert.throws(() => restoreRelease(db, "other", source, current), {status:409});
  run("save",{id,version:2,site:{...examples.studio,name:"Unsaved to public"}});
  restoreRelease(db,"owner",source,current);
  assert.throws(() => restoreRelease(db,"owner",source,current), {status:409});
  const row = db.prepare("SELECT live,version FROM studio_sites WHERE id=?").get(id);
  assert.equal(row.live,1);
  assert.equal(row.version,3);
  assert.equal(rows()[0].restored, "restore");
  assert.equal(rows()[0].health.status, "pending");
  assert.equal(rows()[0].restore, undefined);
});

test("three confirmed content failures roll back to a verified version exactly once", async t => {
  const {db,id,rows,advance}=rollout(t);
  const now=Date.now()+1000;
  await checkNext(db, async()=>null, now);
  advance();
  db.prepare("UPDATE studio_sites SET published=? WHERE id=?").run("{}",id);
  for (let i=0;i<3;i++) {
    assert.equal(await checkNext(db, async()=>"response",now+i*16000),true);
    if(i<2)assert.equal(rows()[0].health.status,"checking");
  }
  assert.equal(rows()[0].version,"v1");
  assert.equal(rows()[0].restored,"rollback");
  assert.equal(rows().filter(item=>item.attention).length,0);
  await checkNext(db,async()=>null,now+50000);
  assert.equal(rows()[0].health.status,"healthy");
  assert.equal(db.prepare("SELECT version FROM studio_sites WHERE id=?").get(id).version,2);
});

test("a host outage opens one alert and clears it after recovery without switching releases", async t => {
  const {db,rows,advance}=rollout(t);
  const now=Date.now()+1000;
  const alerts=()=>db.prepare("SELECT COUNT(*) n FROM deployment_alerts").get().n;
  await checkNext(db,async()=>null,now);
  advance();
  for(let i=0;i<3;i++){
    assert.equal(alerts(),0);
    await checkNext(db,async()=>"unreachable",now+16000*i);
  }
  assert.equal(rows()[0].version,"v2");
  assert.equal(rows()[0].health.status,"unhealthy");
  assert.equal(alerts(),1);
  await checkNext(db,async()=>null,now+100000);
  assert.equal(alerts(),0);
  assert.equal(rows()[0].attention,undefined);
});

test("in-flight checks do not replace a newer publish or revive an unpublished site", async t => {
  const {db,id,rows,advance,run}=rollout(t);
  const now=Date.now()+1000;
  let finish;
  const check=checkNext(db,()=>new Promise(resolve=>{finish=resolve}),now);
  assert.equal(await checkNext(db,async()=>null,now),false);
  advance();
  finish("response");
  await check;
  assert.equal(rows()[0].health.status,"pending");
  assert.equal(rows()[1].health,undefined);
  run("unpublish",{id,version:2});
  assert.equal(await checkNext(db,async()=>null,now+600000),false);
  assert.equal(rows()[0].restore,undefined);
});

test("immutable website checks use the public revision marker and never follow a redirect",async t=>{
  const db=fixture(t);
  const id="a".repeat(32), now=Date.now();
  recordWebsite(db,"Example",id,now,undefined,1);
  const request=async (url, options)=>{
    assert.equal(url.pathname,"/published/"+id);
    assert.equal(options.redirect,"manual");
    assert.equal(options.credentials,"omit");
    return new Response('<html><main data-publication="'+id+'"></main></html>',{headers:{"content-type":"text/html"}});
  };
  await checkNext(db,item=>probe(item,"https://example.invalid",request),now);
  const row=deploymentRows(db,new Set([id]))[0];
  assert.equal(row.health.status,"healthy");
  assert.equal(row.retries,1);
  assert.equal(await probe({website:id},"https://example.invalid",async()=>new Response(null,{status:302})),"response");
});

test("automatic write retries are bounded and exclude permission or validation failures",async()=>{
  let attempts=0;
  const fail=code=>Object.assign(new Error(),{code});
  const result=await retryWrite(()=>{
    if(++attempts===1)throw fail("EAGAIN");
    return true;
  });
  assert.deepEqual(result,{value:true,retries:1});
  attempts=0;
  await assert.rejects(retryWrite(()=>{attempts++;throw fail("EBUSY")}));
  assert.equal(attempts,3);
  attempts=0;
  await assert.rejects(retryWrite(()=>{attempts++;throw fail("EACCES")}));
  assert.equal(attempts,1);
});

test("repeat publish failures yield one stable notice until resolved",t=>{
  const {db,id,run} = rollout(t);
  const notices=()=>db.prepare("SELECT id FROM deployment_alerts").all().map(row=>row.id);
  recordStudioFailure(db,"owner",id,false,1);
  const ids=notices();
  assert.equal(ids.length,1);
  recordStudioFailure(db,"owner",id,false,1);
  assert.deepEqual(notices(),ids);
  run("publish",{id,version:1});
  assert.deepEqual(notices(),[]);
});

test("an intentional unpublish prevents automatic revival of the withdrawn release", async t => {
  const {db,id,rows,advance,run}=rollout(t);
  const now=Date.now()+1000;
  await checkNext(db,async()=>null,now);
  run("unpublish",{id,version:1});
  advance();
  db.prepare("UPDATE studio_sites SET published=? WHERE id=?").run("{}",id);
  for (let i=0;i<3;i++) await checkNext(db,async()=>"response",now+16000*i);
  assert.equal(rows()[0].health.status,"unhealthy");
  assert.equal(rows()[0].version,"v2");
  assert.equal(rows()[0].restored,undefined);
});

test("timeouts do not count toward the three content failures required for rollback", async t => {
  const {db,id,rows,advance}=rollout(t);
  const now=Date.now()+1000;
  await checkNext(db,async()=>null,now);
  advance();
  await checkNext(db,async()=>"unreachable",now);
  await checkNext(db,async()=>"unreachable",now+16000);
  db.prepare("UPDATE studio_sites SET published=? WHERE id=?").run("{}",id);
  await checkNext(db,async()=>"response",now+32000);
  assert.equal(rows()[0].health.status,"unhealthy");
  assert.equal(rows()[0].version,"v2");
  assert.equal(rows()[0].restored,undefined);
});

test("automatic storage retries never override a competing publication", t => {
  const {db,id,rows}=rollout(t);
  const attempt={live:1,seq:1,attempts:1};
  const data={action:"publish",id,version:1};
  updateSite(db,"owner",data,attempt);
  assert.equal(rows()[0].retries,1);
  assert.throws(()=>updateSite(db,"owner",data,attempt),{status:409});
  assert.equal(rows().length,2);
});

test("an expired claim cannot overwrite a newer successful check",async t=>{
  const {db,rows}=rollout(t);
  const now=Date.now()+1000;
  let finish;
  const slow=checkNext(db,()=>new Promise(resolve=>{finish=resolve}),now);
  await checkNext(db,async()=>null,now+31000);
  finish("unreachable");
  await slow;
  assert.equal(rows()[0].health.status,"healthy");
  assert.equal(rows()[0].health.checked,now+31000);
});

test("Checks for a specific publication report failures without changing the live version", async t => {
  const {db, rows, advance} = rollout(t);
  const now = Date.now() + 1000;
  await checkNext(db, async () => null, now);
  advance();
  const { release } = db.prepare("SELECT max(seq) AS release FROM deployment_events").get();
  for (let i = 0; i < 3; i++) {
    assert.equal(await checkNext(db, async () => "content", now + i * 16000, release), true);
  }
  assert.equal(rows()[0].version, "v2");
  assert.equal(rows()[0].health.status, "unhealthy");
  assert.equal(rows()[0].restored, undefined);
});
