import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import {
  appearanceDefaults, appearanceOptions, readAppearance, restoreAppearanceScript, saveAppearance,
} from "../app/build/appearance-preferences.ts";

function memoryStorage() {
  const entries = new Map();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: (key) => entries.delete(key),
    clear: () => entries.clear(),
  };
}

test("each appearance choice survives reload and matches the first paint", () => {
  const storage = memoryStorage();
  for (const [key, choices] of Object.entries(appearanceOptions)) {
    for (const value of choices) {
      assert.deepEqual(saveAppearance(storage, { [key]: value }), []);
      assert.equal(readAppearance(storage)[key], value);
      const dataset = {};
      runInNewContext(restoreAppearanceScript, {
        localStorage: storage, location: { pathname: "/settings/appearance" },
        document: { documentElement: { dataset } },
      });
      assert.equal(dataset[key], value);
    }
  }
});

test("a storage event updates only the affected preference and ignores unrelated keys", () => {
  const storage = memoryStorage();
  storage.setItem("usebydev.font", "Georgia");
  storage.setItem("usebydev.theme", "light");
  assert.deepEqual(readAppearance(storage, "usebydev.theme"), { theme: "light" });
  assert.deepEqual(readAppearance(storage, "usebydev.sidebar"), {});
  storage.setItem("usebydev.theme", "unknown");
  assert.deepEqual(readAppearance(storage, "usebydev.theme"), { theme: "dark" });
  storage.removeItem("usebydev.font");
  assert.deepEqual(readAppearance(storage, "usebydev.font"), { font: "System" });
  storage.clear();
  assert.deepEqual(readAppearance(storage, null), appearanceDefaults);
});

test("blocked storage and failed writes are reported, and failed keys can be retried", () => {
  assert.deepEqual(readAppearance(null), appearanceDefaults);
  assert.deepEqual(readAppearance({ getItem() { throw new Error(); } }), appearanceDefaults);
  assert.deepEqual(saveAppearance(null, { density: "Compact" }), ["density"]);
  const storage = memoryStorage();
  const limited = {
    setItem(key, value) {
      if (key === "usebydev.theme") throw new Error();
      storage.setItem(key, value);
    },
  };
  assert.deepEqual(saveAppearance(limited, { theme: "light", font: "Inter" }), ["theme"]);
  assert.equal(readAppearance(storage).font, "Inter");
  assert.deepEqual(saveAppearance(storage, { theme: "light" }), []);
  assert.equal(readAppearance(storage).theme, "light");
  assert.deepEqual(saveAppearance(storage, { theme: "unknown" }), ["theme"]);
  assert.equal(readAppearance(storage).theme, "light");
});

test("reset restores all five defaults without changing unrelated settings", () => {
  const storage = memoryStorage();
  storage.setItem("usebydev.sidebar", "collapsed");
  const choices = { theme: "graphite", font: "Mono", fontSize: "Large", density: "Compact", motion: "Reduced" };
  assert.deepEqual(saveAppearance(storage, choices), []);
  assert.deepEqual(readAppearance(storage), choices);
  assert.deepEqual(saveAppearance(storage, appearanceDefaults), []);
  assert.deepEqual(readAppearance(storage), appearanceDefaults);
  assert.equal(storage.getItem("usebydev.sidebar"), "collapsed");
});
