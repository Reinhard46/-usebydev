import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { inQuietHours, notificationDefaults, notificationPreferences, validNotificationPreference } from "../app/settings/notification-preferences.ts";
import { historyKey, latestNotices, validNotices } from "../app/settings/notification-history.ts";
import { dismissAccountNotice, initializeNotificationTables, listAccountNotices } from "../app/auth/notification-feed.ts";

test("a damaged entry cannot prevent the rest of the notification feed rendering", () => {
  const good = { id: "one", title: "Preview ready", topic: "projects" };
  const values = [null, {}, 42, good, { ...good, topic: "invalid" }, { ...good, detail: [] },
    { ...good, createdAt: "bad date" }, { ...good, title: {} }, { ...good, projectId: 1 }];
  assert.deepEqual(validNotices(values), [good]);
  assert.deepEqual(validNotices({}), []);
  assert.deepEqual(validNotices(undefined), []);
});

test("guest and account histories never reuse the ownerless legacy key", () => {
  const keys = ["browser", "first", "second"].map(historyKey);
  assert.equal(new Set(keys).size, 3);
  assert.equal(keys.includes("activity.browser"), false);
});

test("local and account notices merge in descending time order", () => {
  const old = { id: "old", createdAt: "2026-01-03T10:00:00.000Z" };
  const newer = { id: "new", createdAt: "2026-01-03T11:00:00.000Z" };
  const missing = { id: "missing" };
  assert.deepEqual(latestNotices([old, missing], [newer]), [newer, old, missing]);
});

test("notifications reject bad preferences without losing unrelated choices", () => {
  const mixed = notificationPreferences({ sound: true, quietEnd: "25:00", quietZone: "Invalid/Zone", inApp: 1 });
  assert.equal(mixed.sound, true);
  assert.equal(mixed.inApp, notificationDefaults.inApp);
  assert.equal(mixed.quietEnd, notificationDefaults.quietEnd);
  assert.equal(mixed.quietZone, notificationDefaults.quietZone);
  assert.equal(validNotificationPreference("quietZone", "Europe/London"), true);
  assert.equal(validNotificationPreference("unknown", true), false);
  assert.equal(validNotificationPreference("quietStart", "24:00"), false);
});

test("quiet hours include start, exclude end and span midnight or the full day", () => {
  const pref = { ...notificationDefaults, quiet: true, quietZone: "UTC", quietStart: "22:00", quietEnd: "07:00" };
  const quiet = (hour, minute) => inQuietHours(pref, new Date(Date.UTC(2026, 11, 15, hour, minute)));
  assert.equal(quiet(21, 59), false);
  assert.equal(quiet(22, 0), true);
  assert.equal(quiet(6, 59), true);
  assert.equal(quiet(7, 0), false);
  pref.quietEnd = "22:00";
  assert.equal(quiet(12, 0), true);
  pref.quiet = false;
  assert.equal(quiet(22, 0), false);
});

test("time zone rules follow seasonal clock changes", () => {
  const pref = { ...notificationDefaults, quiet: true, quietZone: "America/New_York", quietStart: "09:00", quietEnd: "10:00" };
  assert.equal(inQuietHours(pref, new Date("2026-01-05T13:30:00Z")), false);
  assert.equal(inQuietHours(pref, new Date("2026-07-05T13:30:00Z")), true);
});

test("account and support dismissals survive a fresh read without affecting another user or audit history", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`
      CREATE TABLE user(id TEXT PRIMARY KEY);
      INSERT INTO user VALUES ('first'), ('second');
      CREATE TABLE usebydev_account_audit(id TEXT PRIMARY KEY, userId TEXT, action TEXT, outcome TEXT, createdAt TEXT);
      CREATE TABLE usebydev_support_ticket(id TEXT PRIMARY KEY, userId TEXT, subject TEXT);
      CREATE TABLE usebydev_support_message(id TEXT PRIMARY KEY, ticketId TEXT, author TEXT, createdAt TEXT);
      INSERT INTO usebydev_support_ticket VALUES ('ticket', 'first', 'Demo request');
    `);
    initializeNotificationTables(db);
    const now = new Date().toISOString();
    const add = db.prepare("INSERT INTO usebydev_account_audit VALUES (?, ?, ?, ?, ?)");
    add.run("a", "first", "Password sign-in", "failed", now);
    add.run("b", "second", "Email verified", "success", now);
    db.prepare("INSERT INTO usebydev_support_message VALUES (?, ?, ?, ?)").run("reply", "ticket", "team", now);
    const original = listAccountNotices(db, "first");
    assert.equal(original.length, 2);
    const first = original.find((notice) => notice.topic === "security");
    assert.equal(first.title, "Failed sign-in attempt");
    dismissAccountNotice(db, "second", first.id);
    assert.equal(listAccountNotices(db, "first").length, 2);
    assert.equal(db.prepare("SELECT count(*) AS n FROM usebydev_notification_dismissals").get().n, 0);
    for (const item of original) {
      dismissAccountNotice(db, "first", item.id);
      dismissAccountNotice(db, "first", item.id);
    }
    initializeNotificationTables(db);
    assert.deepEqual(listAccountNotices(db, "first"), []);
    assert.equal(listAccountNotices(db, "second").length, 1);
    assert.equal(db.prepare("SELECT count(*) AS n FROM usebydev_account_audit").get().n, 2);
    assert.equal(db.prepare("SELECT count(*) AS n FROM usebydev_notification_dismissals").get().n, 2);
  } finally {
    db.close();
  }
});
