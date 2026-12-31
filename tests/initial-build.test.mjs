import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";

const resolver = registerHooks({
  resolve(name, context, next) {
    return next(["./ai", "./use-builder", "./build-time"].includes(name) ? name + ".ts" : name, context);
  },
});
const { startInitialBuild } = await import("../app/build/initial-build.ts");
const { readBuildStream } = await import("../app/build/use-builder.ts");
resolver.deregister();

function setup(t) {
  const plan = { question: "A shop", brief: "A store for ceramics", revision: 0, sections: [] };
  const draft = {
    id: crypto.randomUUID(), awaitingBuild: true, name: "Shop", prompt: plan.brief,
    target: "web", targets: ["web", "native"], workspace: { plan, turns: [plan] },
    checkpoints: [{ kind: "initial" }],
  };
  let latest = draft;
  const store = {
    userId: crypto.randomUUID(),
    loadProjects: () => ({ projects: latest ? [latest] : [] }),
    saveProject: project => { latest = project; },
  };
  const requests = [];
  t.mock.method(globalThis, "fetch", (path, init) => {
    assert.equal(path, "/api/build");
    const { promise, resolve } = Promise.withResolvers();
    requests.push({ input: JSON.parse(init.body), resolve });
    return promise;
  });
  const result = {
    kind: "site", title: "Ceramics", message: "Shop created", brief: plan.brief,
    steps: ["Add a header"], files: [{ path: "index.html", text: "<h1>Ceramics</h1>" }],
  };
  return { draft, store, result, requests, current: () => latest };
}

test("start at click time, submit the selected plan once and update the same project and checkpoint", async t => {
  const { draft, store, requests, result, current } = setup(t);
  const job = startInitialBuild(store, draft);
  startInitialBuild(store, draft);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].input.mode, "build");
  assert.equal(requests[0].input.brief, draft.workspace.plan.brief);
  assert.deepEqual(requests[0].input.platforms, draft.targets);
  assert.equal(current(), draft);
  requests[0].resolve(Response.json(result));
  await job;
  assert.equal(current().id, draft.id);
  assert.ok(!current().awaitingBuild);
  assert.deepEqual(current().websiteCode, result.files);
  assert.ok(current().workspace.generatedVersion);
  assert.ok(Number.isFinite(current().workspace.plan.buildMs));
  assert.equal(current().workspace.turns[0].buildMs, current().workspace.plan.buildMs);
  assert.equal(current().checkpoints[0].workspace.plan.buildMs, current().workspace.plan.buildMs);
  assert.equal(current().workspace.turns.length, 1);
  assert.deepEqual(current().checkpoints[0].websiteCode, result.files);
  startInitialBuild(store, current());
  assert.equal(requests.length, 1);
});

test("provider errors keep the draft and an explicit retry completes it in place", async t => {
  const { draft, store, requests, result, current } = setup(t);
  const job = startInitialBuild(store, draft);
  requests[0].resolve(Response.json({ error: "Retry" }, { status: 502 }));
  await job;
  assert.equal(current(), draft);
  assert.equal(requests.length, 1);
  const retry = startInitialBuild(store, current());
  requests[1].resolve(Response.json(result));
  await retry;
  assert.equal(current().id, draft.id);
  assert.deepEqual(current().websiteCode, result.files);
});

test("late responses cannot replace a changed plan, overwrite files or recreate a deleted project", async t => {
  const { draft, store, requests, result, current } = setup(t);
  for (const update of [
    { ...draft, workspace: { ...draft.workspace, plan: { ...draft.workspace.plan, brief: "Changed" } } },
    { ...draft, websiteCode: [{ path: "index.html", text: "My edit" }] },
    undefined,
  ]) {
    store.saveProject(draft);
    const job = startInitialBuild(store, draft);
    store.saveProject(update);
    requests.at(-1).resolve(Response.json(result));
    await job;
    assert.equal(current(), update);
  }
  assert.equal(requests.length, 3);
});

test("guests and existing projects do not trigger initial generation", t => {
  const { draft, store, requests } = setup(t);
  startInitialBuild({ ...store, userId: null }, draft);
  startInitialBuild(store, { ...draft, awaitingBuild: false });
  assert.equal(requests.length, 0);
});

test("progress survives split text, suppresses repeated heartbeats and completes without waiting for EOF", async () => {
  const chunks = new TextEncoder().encode('{"stage":"accepted"}\n{"stage":"accepted"}\n{"stage":"writing","size":8}\n{"status":200,"result":{"message":"✓"}}\n');
  let cancelled = false;
  const stream = new ReadableStream({
    start(target) { for (const byte of chunks) target.enqueue(Uint8Array.of(byte)); },
    cancel() { cancelled = true; },
  });
  const updates = [];
  const result = await readBuildStream(stream, (stage, size) => updates.push([stage, size]), 300);
  assert.deepEqual(updates, [["accepted", undefined], ["writing", 8]]);
  assert.equal(result.message, "✓");
  assert.equal(cancelled, true);
  assert.deepEqual(await readBuildStream(new Response('{"status":200,"result":{"ok":true}}').body), { ok: true });
});

test("a stalled or interrupted build always releases the reader and errors are actionable", async () => {
  let cancelled = false;
  const stalled = new ReadableStream({ cancel() { cancelled = true; } });
  await assert.rejects(readBuildStream(stalled, undefined, 25), /interrupted/);
  assert.equal(cancelled, true);
  assert.equal(stalled.locked, false);
  for (const data of ['{"stage":"accepted"}\n','invalid','{"status":503,"result":{"error":"Please retry"}}']) {
    await assert.rejects(readBuildStream(new Response(data).body), /retry/);
  }
});

test("a stale retry never starts a new generation or revives a trashed project", async t => {
  const { draft, store, requests, current } = setup(t);
  for (const update of [
    { ...draft, awaitingBuild: false },
    { ...draft, trashed: true },
    { ...draft, target: "native" },
    { ...draft, prompt: "New brief" },
    undefined,
  ]) {
    store.saveProject(update);
    await startInitialBuild(store, draft);
    assert.equal(requests.length, 0);
    assert.equal(current(), update);
  }
});

test("attaching a photo is separate from explicitly choosing to send it", async t => {
  const {draft, store, requests, result} = setup(t);
  const src = "data:image/jpeg;base64,fixture";
  draft.images = [{id:crypto.randomUUID(),src,name:"sample.jpg"}];
  const job = startInitialBuild(store,draft);
  assert.equal(requests.length,1);
  assert.ok(!("reference" in requests[0].input));
  requests[0].resolve(Response.json(result));
  await job;
});

test("an initial build sends the chosen image once and never sends its filename", async t => {
  const {draft, store, requests, result} = setup(t);
  const src = "data:image/jpeg;base64,fixture";
  draft.images = [{id:crypto.randomUUID(),src,name:"sample.jpg"}];
  const job = startInitialBuild(store,draft,src);
  startInitialBuild(store,draft,src);
  assert.equal(requests.length,1);
  assert.equal(requests[0].input.reference,src);
  assert.ok(!JSON.stringify(requests[0].input).includes("sample.jpg"));
  requests[0].resolve(Response.json(result));
  await job;
});

test("an extra requirement preserves the plan, its steps and the original request through retry", async t => {
  const { draft, store, requests, result, current } = setup(t);
  draft.prompt = "Include a potter biography";
  draft.workspace.plan.sections.push({ title: "Build order", items: ["Add a menu"] });
  draft.workspace.turns.unshift(...Array.from({ length: 7 }, (_, i) => ({ question: "Idea " + i, reply: "Thanks" })));
  const first = startInitialBuild(store, draft);
  assert.equal(requests[0].input.prompt, draft.prompt);
  assert.equal(requests[0].input.brief, draft.workspace.plan.brief);
  assert.deepEqual(requests[0].input.approvedSteps, ["Add a menu"]);
  assert.equal(requests[0].input.originalRequest, "Idea 0");
  requests[0].resolve(Response.json({ error: "Limit reached", code: "daily_limit" }, { status: 429 }));
  await first;
  const retry = startInitialBuild(store, current());
  assert.deepEqual(requests[1].input, requests[0].input);
  requests[1].resolve(Response.json(result));
  await retry;
  assert.equal(current().id, draft.id);
  assert.equal(current().awaitingBuild, undefined);
});

test("a long first message keeps its ending after planning, even with a short conversation", async t => {
  const { draft, store, requests, result } = setup(t);
  const full = "a".repeat(3996) + "Last";
  draft.workspace.turns.unshift({ question: full, reply: "Thanks" });
  const job = startInitialBuild(store, draft);
  assert.equal(requests[0].input.originalRequest, full);
  requests[0].resolve(Response.json(result));
  await job;
});

test("a chosen project name survives a failed build and retry with a generated title", async t => {
  const { draft, store, requests, result, current } = setup(t);
  draft.keepBuildName = true;
  const first = startInitialBuild(store, draft);
  requests[0].resolve(Response.json({ error: "Retry" }, { status: 502 }));
  await first;
  const retry = startInitialBuild(store, current());
  requests[1].resolve(Response.json(result));
  await retry;
  assert.equal(current().name, draft.name);
  assert.equal(current().keepBuildName, undefined);
  assert.deepEqual(current().websiteCode, result.files);
});

test("a later rename takes priority over a pending build title", async t => {
  const { draft, store, requests, result, current } = setup(t);
  const building = startInitialBuild(store, draft);
  store.saveProject({ ...draft, name: "New name" });
  requests[0].resolve(Response.json(result));
  await building;
  assert.equal(current().name, "New name");
  assert.ok(current().websiteCode);
});
