import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";

const resolver = registerHooks({
  resolve(name, context, next) {
    return next(["./ai", "./use-builder", "./build-time"].includes(name) ? name + ".ts" : name, context);
  },
});
const { startInitialBuild } = await import("../app/build/initial-build.ts");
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
