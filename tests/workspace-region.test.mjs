import assert from "node:assert/strict";
import test from "node:test";
import {
  readWorkspaceRegion, saveRegionChange, workspaceDateFormatter, workspaceWeek, weekStartDay,
} from "../app/settings/workspace-region.ts";

const key = "usebydev.workspace-region.v1";
const region = { locale: "en-GB", currency: "EUR", dateFormat: "ymd", weekStart: "monday", timeZone: "Asia/Tokyo" };

function browser(t) {
  const values = new Map([[key, JSON.stringify(region)]]);
  const tab = Object.assign(new EventTarget(), {
    localStorage: {
      getItem: k => values.get(k) ?? null,
      setItem: (k, v) => values.set(k, v),
    },
    navigator: {},
  });
  globalThis.window = tab;
  t.after(() => { delete globalThis.window; });
  return { tab, values };
}

test("concurrent edits read the latest record inside the lock and skip superseded fields", async t => {
  const { tab, values } = browser(t);
  const queue = [];
  tab.navigator.locks = { request: (_, commit) => new Promise(resolve => queue.push(() => resolve(commit()))) };
  const earlier = new AbortController();
  const writes = [
    saveRegionChange({ key: "dateFormat", value: "mdy" }, earlier.signal),
    saveRegionChange({ key: "weekStart", value: "sunday" }),
    saveRegionChange({ key: "dateFormat", value: "dmy" }),
  ];
  earlier.abort();
  values.set(key, JSON.stringify({ ...region, currency: "GBP" }));
  let notifications = 0;
  tab.addEventListener("usebydev:region-changed", () => notifications++);
  for (const release of queue) release();
  assert.deepEqual(await Promise.all(writes), [undefined, "saved", "saved"]);
  assert.equal(notifications, 2);
  assert.deepEqual(readWorkspaceRegion().preferences, { ...region, weekStart: "sunday", currency: "GBP", dateFormat: "dmy" });
});

test("a storage outage cannot replace saved choices with defaults", async t => {
  const { tab, values } = browser(t);
  const original = tab.localStorage.getItem;
  tab.localStorage.getItem = () => { throw new Error("Unavailable"); };
  assert.equal(readWorkspaceRegion().issue, "read");
  assert.equal(await saveRegionChange({ key: "currency", value: "USD" }), "read");
  assert.equal(await saveRegionChange("reset"), "read");
  assert.equal(values.get(key), JSON.stringify(region));
  tab.localStorage.getItem = original;
  assert.equal(await saveRegionChange({ key: "currency", value: "USD" }), "saved");
  assert.deepEqual(readWorkspaceRegion().preferences, { ...region, currency: "USD" });
});

test("failed writes are retryable and unchanged values are not written", async t => {
  const { tab } = browser(t);
  const original = tab.localStorage.setItem;
  const change = { key: "locale", value: "sq-AL" };
  tab.localStorage.setItem = () => { throw new Error("Storage full"); };
  assert.equal(await saveRegionChange({ key: "currency", value: "EUR" }), undefined);
  assert.equal(await saveRegionChange(change), "write");
  assert.deepEqual(readWorkspaceRegion().preferences, region);
  tab.localStorage.setItem = original;
  assert.equal(await saveRegionChange(change), "saved");
  assert.equal(readWorkspaceRegion().preferences.locale, "sq-AL");
});

test("invalid records require an explicit reset, which cannot clear a repaired record", async t => {
  const { values } = browser(t);
  for (const text of ["{", "[]", "null", "false"]) {
    values.set(key, text);
    assert.equal(readWorkspaceRegion().issue, "damaged");
    assert.equal(await saveRegionChange({ key: "currency", value: "USD" }), "damaged");
    assert.equal(values.get(key), text);
  }
  values.set(key, JSON.stringify(region));
  await saveRegionChange("reset");
  assert.deepEqual(readWorkspaceRegion().preferences, region);
  values.set(key, "{");
  assert.equal(await saveRegionChange("reset"), "saved");
  assert.equal(readWorkspaceRegion().issue, undefined);
});

test("missing records and earlier date and language preferences still load", t => {
  const { values } = browser(t);
  values.delete(key);
  assert.equal(readWorkspaceRegion().issue, undefined);
  values.set("usebydev.date-format.v1", "en-CA");
  values.set(key, JSON.stringify({ locale: "de" }));
  assert.equal(readWorkspaceRegion().preferences.locale, "de-DE");
  assert.equal(readWorkspaceRegion().preferences.dateFormat, "ymd");
});

test("short and medium timestamps use the preferred date order and zone, retaining explicit UTC", () => {
  const instant = new Date("2026-03-15T23:45:00Z");
  for (const [dateFormat, expected] of [["ymd", "2026-03-16"], ["mdy", "03/16/2026"], ["dmy", "16/03/2026"]]) {
    for (const dateStyle of ["medium", "short"]) {
      const formatter = workspaceDateFormatter({ dateStyle, timeStyle: "short" }, { ...region, dateFormat });
      assert.equal(formatter.format(instant), expected + ", 08:45");
    }
  }
  const utc = workspaceDateFormatter({ dateStyle: "short", timeStyle: "short", timeZone: "UTC" }, region);
  assert.equal(utc.format(instant), "2026-03-15, 23:45");
});

test("the current week respects local midnight, year boundaries and daylight saving", () => {
  const monday = new Date("2026-03-15T23:45:00Z");
  assert.equal(workspaceWeek(monday, region), "2026-03-16 – 2026-03-22");
  assert.equal(workspaceWeek(monday, { ...region, weekStart: "sunday" }), "2026-03-15 – 2026-03-21");
  const ny = { ...region, timeZone: "America/New_York" };
  assert.equal(workspaceWeek(new Date("2026-03-09T03:30Z"), ny), "2026-03-02 – 2026-03-08");
  assert.equal(workspaceWeek(new Date("2026-01-01T12:00Z"), ny), "2025-12-29 – 2026-01-04");
  assert.equal(weekStartDay("sunday"), 0);
  assert.equal(weekStartDay("monday"), 1);
});
