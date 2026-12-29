import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes } from "node:crypto";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";

const hooks = registerHooks({
  resolve(name, context, next) {
    return next(name.startsWith(".") && !name.endsWith(".ts") ? name + ".ts" : name, context);
  },
});
const setup = await import("../app/github/registration.ts");
const { repositoryClient, websiteBundle } = await import("../app/github/push.ts");
const { isAdminDestination } = await import("../app/admin/destinations.ts");
hooks.deregister();
const random = () => randomBytes(32).toString("hex");
const origin = "https://example.invalid";
const repository = "https://github.com/example/shop";
const files = [{path:"index.html",text:"<main>Latest version</main>"},{path:"styles.css",text:"main{color:navy}"}];

test("GitHub setup is private and scoped, state is session-bound and credentials are encrypted", async t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  process.env.USEBYDEV_CONNECTIONS_SECRET = random();
  assert.ok(isAdminDestination(setup.setupPath));
  const m = setup.manifest(origin);
  assert.equal(m.public,false);
  assert.deepEqual(m.default_permissions,{contents:"write",metadata:"read"});
  assert.equal(m.hook_attributes.active,false);
  assert.deepEqual(m.callback_urls,[origin+"/api/github/callback"]);
  assert.ok(!setup.registration(db));
  const session = random();
  const stale = setup.beginRegistration(db,session);
  const state = setup.beginRegistration(db,session);
  assert.ok(!setup.consumeRegistration(db,session,stale));
  assert.ok(!setup.consumeRegistration(db,random(),state));
  assert.ok(setup.consumeRegistration(db,session,state));
  assert.ok(!setup.consumeRegistration(db,session,state));
  t.mock.method(globalThis,"fetch", async () => Response.json({
    client_secret: random(), client_id:random(), external_url:origin+"/", slug:"sample-app",pem:random(),
  }));
  const app = await setup.convertManifest(random(),origin);
  assert.ok(!Object.hasOwn(app,"pem"));
  setup.saveRegistration(db,app);
  assert.throws(() => setup.saveRegistration(db,app));
  assert.ok(setup.registration(db).clientSecret === app.key);
  assert.ok(!Buffer.from(db.prepare("SELECT sealed FROM usebydev_github_app").get().sealed).includes(app.key));
});

function mockGitHub(t, empty = false) {
  const state = { empty, writes:[], selected:true, public:false, current:null, same:false };
  const previous = "a".repeat(40);
  t.mock.method(globalThis,"fetch",async (input, init) => {
    const url = new URL(input);
    assert.equal(url.origin,"https://api.github.com");
    const route = url.pathname.replace("/repos/example/shop","");
    const data = init.body && JSON.parse(init.body);
    if (data) state.writes.push({route, data});
    if (route === "/user/installations") return Response.json({installations:[{
      id:42, account:{login:"example"},repository_selection:state.selected?"selected":"all",
    }]});
    if (route === "/user/installations/42/repositories") return Response.json({repositories:[{ full_name:"example/shop" }]});
    if (!route) return Response.json({id:7,full_name:"example/shop",private:!state.public,default_branch:"main"});
    if (route === "/branches") return Response.json(state.empty?[]:[{ name:"main" }]);
    if (route === "/git/ref/heads/main") return Response.json({object:{sha:previous}});
    if (route === "/git/ref/heads/usebydev-test") return state.current ? Response.json({object:{sha:state.current}}) : new Response(null,{status:404});
    if (route === "/contents/README.md") { state.empty=false; return Response.json({commit:{sha:previous}}); }
    if (route.startsWith("/git/commits/")) return Response.json({tree:{sha:"base"}});
    if (route === "/git/blobs") return Response.json({sha:"a".repeat(40)});
    if (route === "/git/trees") return Response.json({sha:state.same?"base":"updated"});
    if (route === "/git/commits") return Response.json({sha:"c".repeat(40)});
    if (route === "/git/refs" || route === "/git/refs/heads/usebydev-test") {
      state.current = state.diverged ? "b".repeat(40) : data.sha; return Response.json({});
    }
    throw new Error("Unexpected GitHub endpoint");
  });
  return { state, client:repositoryClient(random(), repository, "test", new AbortController().signal) };
}

test("review is read-only, first push keeps unrelated files and updates are non-forced", async t => {
  const {state,client} = mockGitHub(t);
  const target = await client.preview();
  assert.equal(state.writes.length,0);
  const result = await client.push(target,files);
  assert.equal(result.url,repository+"/tree/usebydev-test");
  assert.equal(state.writes[0].data.base_tree,"base");
  assert.deepEqual(state.writes[0].data.tree.map(entry => entry.content),files.map(file => file.text));
  assert.equal(state.writes.at(-1).data.ref,"refs/heads/usebydev-test");
  await client.push(await client.preview(),files);
  assert.equal(state.writes.at(-1).route,"/git/refs/heads/usebydev-test");
  assert.equal(state.writes.at(-1).data.force,false);
  state.same = true;
  assert.equal((await client.push(await client.preview(),files)).changed,false);
  assert.equal(state.writes.at(-1).route,"/git/trees");
});

test("uploaded project logos use a binary blob at their saved path", async t => {
  const {state, client} = mockGitHub(t);
  const content = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const logo = {path:"images/logo.png", asset:"data:image/png;base64," + content};
  await client.push(await client.preview(), [...files, logo]);
  assert.deepEqual(state.writes.find(write => write.route === "/git/blobs").data, {content, encoding:"base64"});
  const tree = state.writes.find(write => write.route === "/git/trees").data.tree;
  assert.deepEqual(tree.find(file => file.path === logo.path), {path:logo.path, mode:"100644", type:"blob", sha:"a".repeat(40)});
});

test("empty repositories are identified before initializing", async t => {
  const {state,client} = mockGitHub(t,true);
  const review = await client.preview();
  assert.ok(review.initial);
  assert.equal(state.writes.length,0);
  await client.push(review,files);
  assert.equal(state.writes[0].route,"/contents/README.md");
  assert.equal(state.writes.at(-1).data.ref,"refs/heads/usebydev-test");
});

test("changed head, visibility, installation or invalid files stop before any write", async t => {
  const {state,client} = mockGitHub(t);
  const review = await client.preview();
  state.public=true;
  await assert.rejects(client.push(review,files));
  state.public=false;
  state.current="b".repeat(40);
  await assert.rejects(client.push(review,files));
  state.selected=false;
  await assert.rejects(client.preview());
  for (const path of [".github/workflows/job.yml","../hidden.css",".env","a/../bad.js"]) {
    assert.throws(() => websiteBundle([...files,{path,text:""}]));
  }
  assert.throws(() => websiteBundle([...files,{path:"img.png",asset:"/invalid"}]));
  assert.equal(state.writes.length,0);
});

test("a different branch tip after writing never reports a verified upload", async t => {
  const {state, client} = mockGitHub(t);
  const review = await client.preview();
  state.diverged = true;
  await assert.rejects(client.push(review, files), /verify the new GitHub commit/);
});
