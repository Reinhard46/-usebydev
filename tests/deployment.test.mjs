import assert from "node:assert/strict";
import test from "node:test";
import {
  changeProjectTarget, deploymentKeyFor, includesWebsite, isDeploymentTarget,
  legacyDeploymentKey, previousDeploymentTarget, projectDeployment, readDeploymentTarget,
  saveDeploymentTarget, targetVersion,
} from "../app/settings/deployment/preferences.ts";

function storage(t) {
  const values = new Map();
  const fake = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: fake });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else delete globalThis.localStorage;
  });
  return { values, fake };
}

test("account, guest and unclaimed settings are separate", t => {
  const { values } = storage(t);
  values.set(legacyDeploymentKey, "netlify");
  const first = readDeploymentTarget("first");
  assert.equal(first.value, "local");
  assert.equal(previousDeploymentTarget(), "netlify");
  assert.ok(saveDeploymentTarget("first", first.version, "vercel"));
  assert.equal(readDeploymentTarget("second").value, "local");
  assert.equal(readDeploymentTarget("guest").value, "local");
  assert.equal(readDeploymentTarget("first").value, "vercel");
  assert.equal(previousDeploymentTarget(), "netlify");
  assert.equal(readDeploymentTarget(null).state, "unreadable");
});

test("only an absent default uses Local preview", t => {
  const { values, fake } = storage(t);
  const key = deploymentKeyFor("one");
  assert.equal(readDeploymentTarget("one").state, "empty");
  values.set(key, "other");
  const invalid = readDeploymentTarget("one");
  assert.equal(invalid.state, "invalid");
  assert.equal(invalid.value, undefined);
  assert.ok(saveDeploymentTarget("one", invalid.version, "vercel"));
  fake.getItem = () => { throw new Error("Unavailable"); };
  const failed = readDeploymentTarget("one");
  assert.equal(failed.state, "unreadable");
  assert.equal(failed.value, undefined);
  assert.equal(saveDeploymentTarget("one", failed.version, "local"), false);
  assert.equal(values.get(key), "vercel");
});

test("stale saves and failed retries cannot replace a newer default", t => {
  const { values, fake } = storage(t);
  const key = deploymentKeyFor("one");
  const { version } = readDeploymentTarget("one");
  fake.setItem = () => { throw new Error("Full"); };
  assert.throws(() => saveDeploymentTarget("one", version, "netlify"));
  values.set(key, "cloudflare");
  assert.equal(saveDeploymentTarget("one", version, "netlify"), false);
  assert.equal(saveDeploymentTarget("one", readDeploymentTarget("one").version, "cloudflare"), true);
  assert.equal(values.get(key), "cloudflare");
});

test("a project override is isolated and excluded from mobile plans", t => {
  const { values } = storage(t);
  values.set(deploymentKeyFor("one"), "vercel");
  const base = { target: "ios", targets: ["ios", "web"], other: true };
  assert.equal(projectDeployment(base, "one"), "vercel");
  const edited = changeProjectTarget(base, targetVersion(undefined), "netlify");
  assert.equal(edited.other, true);
  assert.equal(base.deploymentTarget, undefined);
  assert.equal(projectDeployment(edited, "one"), "netlify");
  assert.equal(readDeploymentTarget("one").value, "vercel");
  const mobile = { ...edited, targets: ["ios"] };
  assert.equal(includesWebsite(mobile), false);
  assert.equal(projectDeployment(mobile, "one"), undefined);
  assert.throws(() => changeProjectTarget(mobile, targetVersion("netlify"), "local"));
  assert.throws(() => changeProjectTarget(edited, targetVersion(undefined), "local"));
});

test("invalid project targets need a deliberate repair", () => {
  for (const value of ["unknown", "constructor", null, {}, ["local"]]) {
    assert.equal(isDeploymentTarget(value), false);
    const project = { target: "web", deploymentTarget: value };
    assert.equal(projectDeployment(project, null), undefined);
    const repaired = changeProjectTarget(project, targetVersion(value), "cloudflare");
    assert.equal(projectDeployment(repaired, null), "cloudflare");
  }
});
