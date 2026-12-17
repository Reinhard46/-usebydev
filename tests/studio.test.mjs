import test, { after } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { tmpdir } from "node:os";

// Exercise the real server functions with an ephemeral database and synthetic accounts.
const dir = mkdtempSync(join(tmpdir(), "studio-unit-"));
after(() => rmSync(dir, { recursive:true, force:true }));
const load = file => import(pathToFileURL(join(dir,file+".mjs")).href);
for (const file of ["model","database","render","native"]) {
  const source = readFileSync(new URL("../app/studio/"+file+".ts",import.meta.url),"utf8");
  const compiled = stripTypeScriptTypes(source).replaceAll('from "./model"', 'from "./model.mjs"');
  writeFileSync(join(dir,file+".mjs"),compiled);
}
const db = await load("database");
const { readSite, examples, fromBrief } = await load("model");
const { renderSite } = await load("render");
const { ios, android } = await load("native");
const owner="sample", viewer="reader", stranger="other";
const site=examples.cleaning;
const create={action:"create",site,request:"create-one"};
function fixture(t) {
  const conn=new DatabaseSync(":memory:");
  t.after(()=>conn.close());
  conn.exec("PRAGMA foreign_keys=ON; CREATE TABLE user(id TEXT PRIMARY KEY,name TEXT,email TEXT,emailVerified INTEGER,createdAt INTEGER);");
  for(const id of [owner,viewer,stranger]) {
    conn.prepare("INSERT INTO user VALUES(?,?,?,?,?)").run(id,id,id+"@example.test",1,Date.now());
  }
  return db.initialize(conn);
}
const code = n => error => error.status===n;

test("business brief extracts the supplied details and supports four editable templates",()=>{
  const draft = fromBrief("A cleaning business called River in Bath offering carpets, windows and curtains");
  assert.equal(draft.name,"River");
  assert.equal(draft.area,"Bath");
  assert.deepEqual(draft.services,["carpets","windows","curtains"]);
  for(const value of Object.values(examples)) assert.deepEqual(readSite(value),value);
  assert.throws(()=>readSite({...site,services:[]}),code(400));
  assert.throws(()=>readSite({...site,accent:"blue"}),code(400));
});

test("preview and public pages escape custom fields and omit private data",()=>{
  const draft=readSite({...site,name:"O'Neill & <Landing>",heading:"<script>sample</script>",privateNotes:"internal"});
  const preview=renderSite(draft);
  assert.ok(!preview.includes("<script>")&&!preview.includes("internal"));
  assert.ok(preview.includes("&lt;Landing&gt;")&&!preview.includes("<form"));
  const published=renderSite(draft,{request:"first"});
  assert.ok(published.includes("<form")&&!published.includes("internal"));
  assert.ok(!renderSite(draft,{received:true}).includes("<form"));
  const retry=renderSite(draft,{request:"retry",retry:{message:"saved </textarea> text"}});
  assert.ok(retry.includes("saved &lt;/textarea&gt; text"));
  assert.ok(!renderSite({...draft,accent:"</style><script>"}).includes("<script>"));
});

test("retry creates only one design, published versions stay stable and restores append history",t=>{
  const c=fixture(t);
  const {id}=db.updateSite(c,owner,create);
  assert.equal(db.updateSite(c,owner,create).id,id);
  assert.equal(db.publicSite(c,id),null);
  db.updateSite(c,owner,{id,action:"publish",version:1});
  db.updateSite(c,owner,{id,action:"save",version:1,site:examples.salon});
  assert.equal(db.publicSite(c,id).site.name,site.name);
  assert.equal(db.updateSite(c,owner,{id,action:"save",version:1,site:examples.salon}).version,2);
  assert.throws(()=>db.updateSite(c,owner,{id,action:"save",version:1,site}),code(409));
  db.updateSite(c,owner,{id,action:"publish",version:2});
  assert.equal(db.publicSite(c,id).site.name,examples.salon.name);
  const restored=db.updateSite(c,owner,{id,action:"restore",version:2,restore:1});
  assert.equal(restored.site.name,site.name);
  assert.equal(restored.version,3);
  assert.equal(db.history(c,owner,id).length,3);
  db.updateSite(c,owner,{id,action:"unpublish",version:3});
  assert.equal(db.publicSite(c,id),null);
});

test("members can only use granted features and revocation takes effect immediately",t=>{
  const c=fixture(t);
  const {id}=db.updateSite(c,owner,create);
  assert.equal(db.listSites(c,viewer).length,0);
  assert.throws(()=>db.history(c,viewer,id),code(404));
  const email=viewer+"@example.test";
  db.team(c,owner,id,{email,access:"viewer"});
  assert.equal(db.listSites(c,viewer)[0].role,"viewer");
  const edit={id,action:"save",version:1,site:examples.studio};
  assert.throws(()=>db.updateSite(c,viewer,edit),code(403));
  db.team(c,owner,id,{email,access:"editor"});
  assert.equal(db.updateSite(c,viewer,edit).version,2);
  for(const action of ["publish","list","unpublish"]) {
    assert.throws(()=>db.updateSite(c,viewer,{id,action,version:2}),code(403));
  }
  assert.throws(()=>db.leads(c,viewer,id),code(403));
  assert.throws(()=>db.team(c,viewer,id),code(403));
  db.team(c,owner,id,{email,access:"remove"});
  assert.equal(db.listSites(c,viewer).length,0);
});

test("enquiries require a published site, deduplicate retries and stay in the owner inbox",t=>{
  const c=fixture(t);
  const {id}=db.updateSite(c,owner,create);
  const data={name:"Sample",email:"request@example.test",message:"A new enquiry",request:"one"};
  assert.throws(()=>db.newLead(c,id,data),code(404));
  db.updateSite(c,owner,{id,action:"publish",version:1});
  assert.throws(()=>db.newLead(c,id,{...data,email:"invalid"}),code(400));
  db.newLead(c,id,data);db.newLead(c,id,data);
  const entries=db.leads(c,owner,id);
  assert.equal(entries.length,1);
  assert.throws(()=>db.leads(c,stranger,id),code(404));
  assert.equal(db.leads(c,owner,id,{lead:entries[0].id,status:"Contacted"})[0].status,"Contacted");
  assert.equal(db.adminReport(c).enquiries,1);
});

test("community visibility requires owner opt-in, shows published content only and deduplicates stars",t=>{
  const c=fixture(t);
  const {id}=db.updateSite(c,owner,create);
  db.updateSite(c,owner,{id,action:"publish",version:1});
  assert.equal(db.gallery(c,viewer).length,0);
  db.updateSite(c,owner,{id,action:"list",version:1,listed:true});
  db.updateSite(c,owner,{id,action:"save",version:1,site:examples.trades});
  db.like(c,viewer,id,true);db.like(c,viewer,id,true);
  assert.deepEqual(db.gallery(c,viewer),[{id,site,stars:1,liked:true}]);
  db.updateSite(c,owner,{id,action:"unpublish",version:2});
  assert.equal(db.gallery(c,viewer).length,0);
});

test("backups are scoped to an account, version checked, deduplicated and retained for 20 revisions",t=>{
  const c=fixture(t);
  const project={id:"saved",name:"Example",prompt:"A starter site",target:"web"};
  const data={project,draft:"unfinished"};
  const first=db.backup(c,owner,{version:0,data});
  assert.equal(db.backup(c,owner,{version:0,data}).digest,first.digest);
  assert.deepEqual(db.getBackup(c,owner,project.id,1),data);
  assert.throws(()=>db.getBackup(c,stranger,project.id,1),code(404));
  assert.throws(()=>db.backup(c,owner,{version:0,data:{...data,draft:"other work"}}),code(409));
  assert.throws(()=>db.backup(c,owner,{version:1,data:{draft:"",project:{}}}),code(400));
  assert.equal(db.listBackups(c,stranger).length,0);
  for(let version=1;version<=21;version++) db.backup(c,owner,{version,data:{...data,draft:String(version)}});
  assert.equal(db.backupHistory(c,owner,project.id).length,20);
  assert.equal(db.listBackups(c,owner)[0].version,22);
  assert.equal(db.usage(c,owner).versions,20);
  assert.throws(()=>db.getBackup(c,owner,project.id,1),code(404));
  c.prepare("DELETE FROM user WHERE id=?").run(owner);
  assert.equal(db.listBackups(c,owner).length,0);
});

test("native source packages contain the current site's text and the public link",()=>{
  for(const generate of [ios,android]){
    const url="https://example.test/sites/sample";
    const result=generate(site,url);
    assert.ok(Object.keys(result).length>1);
    const source=Object.values(result).join("\n");
    assert.ok(source.includes(site.name)&&source.includes(url));
  }
});

test("platform follow-up tracks trial accounts separately from site content",t=>{
  const c=fixture(t);
  db.updateSite(c,owner,create);
  const report=db.adminReport(c,"sam",{customer:owner,status:"Follow up"});
  assert.equal(report.customers.length,1);
  assert.equal(report.customers[0].status,"Follow up");
  assert.equal(report.customers[0].sites,1);
  assert.throws(()=>db.adminReport(c,"",{customer:owner,status:"anything"}),code(400));
  assert.equal(db.listSites(c,owner)[0].site.name,site.name);
});
