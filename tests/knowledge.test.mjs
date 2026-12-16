import { test } from "node:test";
import assert from "node:assert/strict";
import {
  workspaceKeyFor, legacyKnowledgeKey, activeKnowledgeNotes, loadWorkspaceKnowledge,
  saveWorkspaceKnowledge, isProjectKnowledge, changeKnowledge,
} from "../app/build/knowledge.ts";

const note = { id: "a", text: "Only from the first workspace" };
const before = { enabled: true, notes: [note] };
const scope = "example-one";
function storage(t) {
  const data = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  return data;
}

test("plans exclude other accounts, unresolved sessions and ownerless libraries", t => {
  const data = storage(t);
  data.set(legacyKnowledgeKey, JSON.stringify(before));
  assert.deepEqual(activeKnowledgeNotes(scope), []);
  saveWorkspaceKnowledge(scope, before);
  assert.deepEqual(activeKnowledgeNotes(scope), [note.text]);
  assert.deepEqual(activeKnowledgeNotes("example-two"), []);
  assert.deepEqual(activeKnowledgeNotes("guest"), []);
  assert.deepEqual(activeKnowledgeNotes(null, before), []);
  assert.throws(() => saveWorkspaceKnowledge(null, before));
  assert.throws(() => loadWorkspaceKnowledge(null));
  assert.equal(data.get(legacyKnowledgeKey), JSON.stringify(before));
});

test("malformed data stays intact, valid project context can still be used", t => {
  const data = storage(t);
  data.set(workspaceKeyFor(scope), "{");
  assert.throws(() => loadWorkspaceKnowledge(scope));
  assert.deepEqual(activeKnowledgeNotes(scope, before), [note.text]);
  assert.deepEqual(activeKnowledgeNotes(scope, { enabled: true }), []);
  assert.equal(data.get(workspaceKeyFor(scope)), "{");
});

test("validation enforces the form limits and unique nonblank identities", () => {
  assert.equal(isProjectKnowledge({ ...before, notes: [note, { ...note }] }), false);
  for (const entry of [{ id: " " }, { text: " " }, { title: "z".repeat(121) }, { text: "x".repeat(601) }]) {
    assert.equal(isProjectKnowledge({ ...before, notes: [{ ...note, ...entry }] }), false);
  }
  assert.ok(isProjectKnowledge({ ...before, notes: [{ ...note, title: "z".repeat(120), text: "x".repeat(600) }] }));
});

test("stale changes and confirmations cannot overwrite or delete the latest version", () => {
  const edit = { type: "edit", before: note, patch: { text: "Revised" } };
  const newer = changeKnowledge(before, edit);
  assert.equal(newer.notes[0].text, "Revised");
  assert.equal(changeKnowledge(newer, edit), undefined);
  assert.equal(changeKnowledge(newer, { type: "delete", before: note }), undefined);
  assert.equal(changeKnowledge({ enabled: true, notes: [] }, edit), undefined);
  assert.equal(changeKnowledge(newer, { type: "add", note }), undefined);
  assert.equal(before.notes[0].text, note.text);
});

test("independent edits merge, turning memory off survives a subsequent add", t => {
  storage(t);
  const other = { id: "b", text: "Other", enabled: false };
  const off = changeKnowledge(before, { type: "memory", before: true, enabled: false });
  const two = changeKnowledge(off, { type: "add", note: other });
  assert.equal(two.enabled, false);
  const merged = changeKnowledge(two, { type: "edit", before: note, patch: { title: "Revised" } });
  assert.deepEqual(merged.notes[1], other);
  saveWorkspaceKnowledge(scope, merged);
  assert.deepEqual(activeKnowledgeNotes(scope), []);
  saveWorkspaceKnowledge(scope, { ...merged, enabled: true });
  assert.deepEqual(activeKnowledgeNotes(scope), [note.text]);
  assert.deepEqual(changeKnowledge(merged, { type: "delete", before: merged.notes[0] }).notes, [other]);
});
