import assert from "node:assert/strict";
import test from "node:test";
import { previewPrivacyChanges, queuePrivacyChange, matchesPrivacyAccount, privacyDefaults, readPrivacySnapshot, retentionOptions } from "../app/settings/privacy-data.ts";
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

test("Quick edits keep the in-flight request and only the latest waiting choice per field", () => {
  const active = { field: "trainingOptOut", value: false };
  const first = { field: "chatRetention", value: "30-days" };
  const last = { field: "chatRetention", value: "90-days" };
  const optInAgain = { field: "trainingOptOut", value: true };
  const queue = [active, first, optInAgain];
  const next = queuePrivacyChange(queue, last);
  assert.deepEqual(next, [active, optInAgain, last]);
  assert.deepEqual(queuePrivacyChange(next, active), [active, last]);
  assert.deepEqual(queue, [active, first, optInAgain]);
});

test("Earlier save responses cannot reverse a newer selection or publish a profile link", () => {
  const saved = { ...privacyDefaults, chatRetention: "30-days" };
  const pending = [{ field: "chatRetention", value: "90-days" }, { field: "visibility", value: "public" }];
  const preview = previewPrivacyChanges(saved, pending);
  assert.equal(preview.chatRetention, "90-days");
  assert.equal(preview.visibility, "public");
  assert.equal(preview.profileId, null);
  assert.equal(saved.chatRetention, "30-days");
  assert.equal(previewPrivacyChanges(saved, []).visibility, "private");
});

test("A pending export cannot be duplicated by a repeated click", () => {
  const request = { field: "export", downloading: false };
  const queue = [request, { field: "snapshotRetention", value: "1-year" }];
  assert.deepEqual(queuePrivacyChange(queue, request), queue);
  assert.equal(previewPrivacyChanges(privacyDefaults, queue).exportRequestedAt, null);
});
