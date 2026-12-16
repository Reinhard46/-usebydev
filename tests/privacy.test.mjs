import assert from "node:assert/strict";
import test from "node:test";
import { matchesPrivacyAccount, privacyDefaults, readPrivacySnapshot, retentionOptions } from "../app/settings/privacy-data.ts";
import { legacyProjectKey, newProjects, projectKeyFor, selectProjects } from "../app/build/project-storage.ts";

test("Privacy reads and writes require the displayed account", () => {
  assert.ok(matchesPrivacyAccount("first", "first"));
  for (const other of [null, undefined, "other", "", ["first"]]) {
    assert.equal(matchesPrivacyAccount("first", other), false);
  }
  assert.equal(matchesPrivacyAccount("", ""), false);
});

test("Privacy reads reject stale or incomplete account snapshots", () => {
  const saved = { ...privacyDefaults, accountId: "first" };
  assert.equal(readPrivacySnapshot(saved, "first").visibility, "private");
  for (const invalid of [null, {}, { ...saved, visibility: "public" }, { ...saved, exportRequestedAt: "invalid" },
    { ...saved, trainingOptOut: "off" }, { ...saved, chatRetention: null }, { ...saved, snapshotRetention: 90 }]) {
    assert.throws(() => readPrivacySnapshot(invalid, "first"));
  }
  assert.throws(() => readPrivacySnapshot(saved, "second"));
});

test("Both retention controls accept each supported period", () => {
  for (const { value } of retentionOptions) {
    for (const field of ["chatRetention", "snapshotRetention"]) {
      const saved = { ...privacyDefaults, accountId: "example", [field]: value };
      assert.equal(readPrivacySnapshot(saved, "example")[field], value);
    }
  }
});

test("Signed-in accounts, guest projects and unassigned originals have independent storage", () => {
  const keys = [null, "first", "second", "guest"].map(projectKeyFor);
  assert.equal(new Set([...keys, legacyProjectKey]).size, keys.length + 1);
  assert.throws(() => projectKeyFor(""));
});

test("Older projects need selection and restore never overwrites earlier work", () => {
  const old = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.deepEqual(selectProjects(old, new Set()), []);
  const selected = selectProjects(old, new Set(["a", "b"]));
  const current = [{ id: "a", name: "Updated" }];
  assert.deepEqual(newProjects(current, [...selected, ...selected]), [{ id: "b" }]);
  assert.equal(current[0].name, "Updated");
  assert.equal(old.length, 3);
});
