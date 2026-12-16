import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultStack, isStackPreferences, loadStackPreferences, planDefaults, readPreferences, savePreferences,
  stackKeyFor, stackPreferencesKey,
} from "../app/settings/stacks/preferences.ts";
import {
  incompatibleTargets, selectionVersion, toggleTargetSelection, validSelection,
} from "../app/settings/stacks/platforms.ts";

const choice = { backend: "python", strictTypeScript: true };
const defaults = brief => planDefaults(choice, brief, ["Website"]);

test("a saved backend yields to explicit choices and exclusions", () => {
  for (const text of ["Node.js backend", "Node backend", "NodeJS backend", "Use Go for the backend",
    "PHP for the backend", "with a Ruby on Rails backend", "no backend", "static website",
    "Use Express", "Use Firebase", "use a FastAPI server", "Use Cloudflare Workers"]) {
    assert.equal(defaults(text).some(line => line.includes("Preferred backend")), false, text);
  }
  for (const text of ["An express delivery company", "Teach Python to beginners", "A local bookstore"]) {
    assert.ok(defaults(text).some(line => line.includes("Python / FastAPI")), text);
  }
});

test("strict mode respects the brief, the target and the selected setting", () => {
  for (const text of ["plain JavaScript only", "no TypeScript", "without strict mode", "strict: false"]) {
    assert.equal(defaults(text).some(line => line.includes("TypeScript")), false, text);
  }
  for (const name of ["Website", "Native app", "Desktop"]) {
    assert.ok(planDefaults(choice, "", [name]).some(line => line.includes("strict mode")));
  }
  assert.equal(planDefaults(choice, "", ["iOS · Swift", "Android · Kotlin"]).length, 1);
  assert.deepEqual(planDefaults(defaultStack, "", ["Website"]), []);
});

test("invalid project preferences never produce plan instructions", () => {
  for (const value of [null, undefined, [], { backend: "bad", strictTypeScript: true },
    { backend: "node", strictTypeScript: "false" }, { backend: "node" }]) {
    assert.equal(isStackPreferences(value), false);
    assert.deepEqual(planDefaults(value, "", ["Website"]), []);
  }
});

test("reject mismatched primary, duplicate and conflicting mobile targets", () => {
  assert.equal(validSelection({ target: "ios", targets: ["web"] }), false);
  assert.equal(validSelection({ target: "web", targets: ["web", "web"] }), false);
  for (const id of ["ios", "android"]) {
    assert.equal(validSelection({ target: "native", targets: ["native", id] }), false);
  }
  assert.equal(validSelection({ target: "ios", targets: ["web", "ios", "android"] }), true);
  assert.equal(validSelection({ target: "web" }), true);
});

test("platform replacements preserve compatible targets and change the selection version", () => {
  const previous = ["web", "desktop", "ios", "android"];
  assert.deepEqual(incompatibleTargets(previous, "native"), ["ios", "android"]);
  const next = toggleTargetSelection(previous, "native");
  assert.deepEqual(next, ["web", "desktop", "native"]);
  assert.deepEqual(toggleTargetSelection(next, "android"), ["web", "desktop", "android"]);
  assert.notEqual(selectionVersion({ target: "web", targets: previous }), selectionVersion({ target: "web", targets: next }));
});

test("account and guest settings are isolated, and failed reads cannot clear a previous choice", () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map([[stackPreferencesKey, JSON.stringify(choice)]]);
  let blocked = false;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem(key) { if (blocked) throw new Error("Unavailable"); return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, value); },
  } });
  try {
    assert.deepEqual(loadStackPreferences("guest"), defaultStack);
    assert.equal(loadStackPreferences(null), undefined);
    savePreferences("first", choice);
    savePreferences("second", { backend: "node" });
    assert.deepEqual(loadStackPreferences("first"), choice);
    assert.equal(loadStackPreferences("second").strictTypeScript, false);
    blocked = true;
    assert.throws(() => savePreferences("first", { strictTypeScript: false }));
    blocked = false;
    assert.deepEqual(loadStackPreferences("first"), choice);
    values.set(stackKeyFor("first"), "{");
    assert.equal(readPreferences(stackKeyFor("first")).state, "invalid");
    assert.throws(() => savePreferences("first", choice));
    assert.equal(values.get(stackKeyFor("first")), "{");
    savePreferences("first", defaultStack, true);
    assert.deepEqual(loadStackPreferences("first"), defaultStack);
    assert.throws(() => savePreferences("first", defaultStack, true));
    assert.equal(values.get(stackPreferencesKey), JSON.stringify(choice));
  } finally {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else delete globalThis.localStorage;
  }
});
