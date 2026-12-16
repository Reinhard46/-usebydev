import assert from "node:assert/strict";
import test from "node:test";
import { projectAccess } from "../app/build/project-access.ts";
import { comparisonRows, freeFeatures, planStatus, proposals, readPlanView } from "../app/settings/plan-options.ts";

const guest = { data: null, isPending: false, isRefetching: false, error: null };
const pending = { ...guest, isPending: true, isRefetching: true };
const signedIn = { ...guest, data: { user: { id: "example" } } };

test("only a confirmed guest can keep guest projects through a pending refresh", () => {
  assert.equal(projectAccess("checking", pending), "checking");
  assert.equal(projectAccess("checking", guest), "guest");
  assert.equal(projectAccess("guest", pending), "guest");
  assert.equal(projectAccess("guest", signedIn), "account");
  assert.equal(projectAccess("account", pending), "unavailable");
  assert.equal(projectAccess("account", guest), "guest");
});

test("failed account checks block project access until a successful retry", () => {
  for (const session of [guest, signedIn]) {
    const failed = projectAccess("account", { ...session, error: new Error("Offline") });
    assert.equal(failed, "unavailable");
    assert.equal(projectAccess(failed, { ...session, isRefetching: true }), "unavailable");
    assert.equal(projectAccess(failed, session), session.data ? "account" : "guest");
  }
});

test("Free is active only after verifying a signed-in account", () => {
  assert.equal(planStatus(true, true), "Active");
  assert.equal(planStatus(false, true), "Available");
  assert.equal(planStatus(true, false), "Available");
  assert.equal(planStatus(false, false), "Available");
});

test("plan links override the tab view without closing open questions", () => {
  const saved = { compare: true, credits: true, pricing: false };
  assert.deepEqual(readPlanView(saved, null), saved);
  assert.deepEqual(readPlanView(saved, "overview"), { ...saved, compare: false });
  assert.equal(readPlanView({}, "compare").compare, true);
  assert.equal(readPlanView(saved, "unknown").compare, true);
});

test("ignore malformed tab preferences and keep only public view choices", () => {
  const defaults = { compare: false, credits: false, pricing: false };
  for (const input of [null, "compare", [], { compare: 1, credits: "true", other: true }]) {
    assert.deepEqual(readPlanView(input, null), defaults);
  }
});

test("comparison includes the Free summary and every proposed feature in tier order", () => {
  assert.match(freeFeatures, /build plans/);
  assert.deepEqual(comparisonRows[0], { name: freeFeatures, from: 0 });
  assert.deepEqual(proposals.map(p => p.credits), ["Personal", "Shared", "By team"]);
  assert.equal(comparisonRows.length, 10);
  const features = [freeFeatures];
  for (let index = 0; index <= proposals.length; index++) {
    if (index) features.push(...proposals[index - 1].features);
    assert.deepEqual(comparisonRows.filter(row => row.from <= index).map(row => row.name), features);
  }
});
