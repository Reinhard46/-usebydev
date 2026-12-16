import assert from "node:assert/strict";
import test from "node:test";
import { billingUsage } from "../app/settings/billing-usage.ts";
import { patchBrowserPreferences, readBrowserPreferences } from "../app/settings/notification-preferences.ts";

const project = (id, extra) => ({ id, name: "Example", ...extra });

test("usage counts valid preview IDs, checkpoints and UTF-8 project bytes", () => {
  const projects = [project("a", { name: "École", publishedSite: "a".repeat(32), checkpoints: [{ id: "start" }, { id: "end" }] }), project("b")];
  const usage = billingUsage(projects);
  assert.equal(usage.incomplete, false);
  assert.equal(usage.previews, 1);
  assert.equal(usage.checkpoints, 2);
  assert.equal(usage.items.length, 2);
  assert.equal(usage.bytes, projects.reduce((sum, item) => sum + Buffer.byteLength(JSON.stringify(item)), 0));
  assert.equal(billingUsage([]).incomplete, false);
});

test("project rows have accessible names and unique, usable destinations", () => {
  const projects = [project("one", { name: "  " }), project("one"), project("../"), project(""), project("two")];
  const before = JSON.stringify(projects);
  const result = billingUsage(projects);
  assert.deepEqual(result.items.map(item => item.id), ["one", "two"]);
  assert.equal(result.items[0].name, "Untitled project");
  assert.equal(result.incomplete, true);
  assert.equal(JSON.stringify(projects), before);
});

test("damaged checkpoints and preview values cannot inflate totals or show NaN", () => {
  for (const checkpoints of ["abc", null, { length: "unknown" }, [null, {}, { id: " " }]]) {
    const usage = billingUsage([project("one", { checkpoints, publishedSite: "  " })]);
    assert.equal(usage.incomplete, true);
    assert.equal(usage.previews, 0);
    assert.equal(usage.checkpoints, 0);
  }
  const usage = billingUsage([project("one", { checkpoints: [{ id: "x" }, { id: "x" }, null] })]);
  assert.equal(usage.checkpoints, 1);
  assert.equal(usage.incomplete, true);
});

function memory(value = null) {
  return {
    value,
    writes: 0,
    getItem() { return this.value; },
    setItem(_, next) { this.writes++; this.value = next; },
  };
}

test("missing guest preferences allow a first edit without writing every default", () => {
  const store = memory();
  const initial = readBrowserPreferences(store, "settings");
  assert.equal(initial.ok, true);
  assert.equal(initial.preferences.billing, true);
  const saved = patchBrowserPreferences(store, "settings", { billing: false });
  assert.equal(saved.preferences.billing, false);
  assert.deepEqual(JSON.parse(store.value), { billing: false });
});

test("a denied read or damaged guest record blocks overwrites", () => {
  for (const original of ["{", "null", "[]", "false", '{"emailBilling":"yes"}', '{"quietStart":"25:00"}']) {
    const store = memory(original);
    assert.equal(readBrowserPreferences(store, "settings").ok, false);
    assert.equal(patchBrowserPreferences(store, "settings", { billing: true }).ok, false);
    assert.equal(store.writes, 0);
    assert.equal(store.value, original);
  }
  const blocked = memory();
  blocked.getItem = () => { throw new Error("Storage unavailable"); };
  assert.equal(patchBrowserPreferences(blocked, "settings", { billing: true }).ok, false);
  assert.equal(blocked.writes, 0);
});

test("a guest edit merges with the latest stored preferences including unknown fields", () => {
  const store = memory('{"projects":true}');
  readBrowserPreferences(store, "settings");
  const concurrent = { projects: false, inApp: false, emailBilling: false, extra: 1 };
  store.value = JSON.stringify(concurrent);
  const updated = patchBrowserPreferences(store, "settings", { billing: false });
  assert.deepEqual(JSON.parse(store.value), { ...concurrent, billing: false });
  assert.equal(updated.preferences.projects, false);
  assert.equal(updated.preferences.emailBilling, false);
});

test("a failed guest write never reports success and can be retried", () => {
  const store = memory('{"projects":false}');
  const original = store.setItem;
  store.setItem = () => { throw new Error("Write unavailable"); };
  assert.throws(() => patchBrowserPreferences(store, "settings", { billing: false }));
  assert.equal(store.value, '{"projects":false}');
  store.setItem = original;
  assert.equal(patchBrowserPreferences(store, "settings", { billing: false }).ok, true);
  assert.equal(store.writes, 1);
});
