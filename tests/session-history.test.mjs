import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import {
  clearSessionHistory, initialiseSessionHistory, listSessionHistory,
  recordSessionEnd, revokeActiveSessions, sessionHistoryPage,
} from "../app/auth/session-history.ts";

const past = new Date(Date.now() - 3_600_000).toISOString();
const future = new Date(Date.now() + 3_600_000).toISOString();

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE user (id TEXT PRIMARY KEY);
    INSERT INTO user VALUES ('a'), ('b');
    CREATE TABLE session (id TEXT PRIMARY KEY, userId TEXT, createdAt TEXT, updatedAt TEXT,
      expiresAt TEXT, userAgent TEXT, ipAddress TEXT);
  `);
  const add = (id, userId = "a", expiresAt = future) => db.prepare(
    "INSERT INTO session VALUES (?, ?, ?, ?, ?, NULL, NULL)"
  ).run(id, userId, past, past, expiresAt);
  return { db, add };
}

test("upgrading old history preserves rows without guessing which logouts were revocations", t => {
  const { db } = fixture(t);
  db.exec(`
    CREATE TABLE usebydev_session_history (
      id TEXT PRIMARY KEY, userId TEXT, createdAt TEXT, updatedAt TEXT, expiresAt TEXT,
      userAgent TEXT, ipAddress TEXT, status TEXT CHECK (status IN ('revoked','expired')), endedAt TEXT
    );
  `);
  for (const status of ["revoked", "expired"]) {
    db.prepare("INSERT INTO usebydev_session_history VALUES (?, 'a', ?, ?, ?, NULL, NULL, ?, ?)")
      .run(status, past, past, past, status, past);
  }
  initialiseSessionHistory(db);
  initialiseSessionHistory(db);
  assert.deepEqual(sessionHistoryPage(db, "a").historyCounts, { revoked: 0, expired: 1, signed_out: 0, ended: 1 });
  assert.equal(listSessionHistory(db, "a").length, 2);
});

test("revoke affects only active, non-current sessions of the signed-in account and reports no-ops", t => {
  const { db, add } = fixture(t);
  initialiseSessionHistory(db);
  add("here"); add("one"); add("two"); add("gone", "a", past); add("other", "b");
  for (const id of ["here", "gone", "other", "missing"]) {
    assert.equal(revokeActiveSessions(db, "a", "here", id), 0);
  }
  assert.equal(revokeActiveSessions(db, "a", "here", "one"), 1);
  assert.equal(revokeActiveSessions(db, "a", "here", "one"), 0);
  assert.equal(revokeActiveSessions(db, "a", "here"), 1);
  assert.equal(revokeActiveSessions(db, "a", "here"), 0);
  assert.deepEqual(sessionHistoryPage(db, "a").historyCounts, { revoked: 2, expired: 1, signed_out: 0, ended: 0 });
  assert.deepEqual(db.prepare("SELECT id FROM session ORDER BY id").all().map(row => row.id), ["gone", "here", "other"]);
  assert.equal(listSessionHistory(db, "b").length, 0);
});

test("manual sign-out stays distinct and expired entries appear only once before and after cleanup", t => {
  const { db, add } = fixture(t);
  initialiseSessionHistory(db);
  add("here"); add("logout"); add("timeout", "a", past);
  db.prepare("DELETE FROM session WHERE id = 'logout'").run();
  recordSessionEnd(db, "a", "logout", "signed_out");
  const expected = { signed_out: 1, revoked: 0, expired: 1, ended: 0 };
  assert.deepEqual(sessionHistoryPage(db, "a").historyCounts, expected);
  db.prepare("DELETE FROM session WHERE id = 'timeout'").run();
  recordSessionEnd(db, "a", "timeout", "signed_out");
  assert.deepEqual(sessionHistoryPage(db, "a").historyCounts, expected);
});

test("history pages are bounded with stable ties, full totals, complete exports and scoped clearing", t => {
  const { db, add } = fixture(t);
  initialiseSessionHistory(db);
  add("current"); add("other", "b"); add("expired", "a", past); add("other-expired", "b", past);
  for (let i = 0; i < 40; i++) add("s" + i);
  assert.equal(revokeActiveSessions(db, "a", "current"), 40);
  const pages = [0, 20, 40].map(offset => sessionHistoryPage(db, "a", offset));
  assert.deepEqual(pages.map(p => p.history.length), [20, 20, 1]);
  assert.deepEqual(pages.map(p => p.nextOffset), [20, 40, null]);
  assert.ok(pages.every(p => p.historyCounts.revoked === 40 && p.historyCounts.expired === 1));
  const ids = pages.flatMap(page => page.history.map(item => item.id));
  assert.equal(new Set(ids).size, 41);
  assert.deepEqual(ids, listSessionHistory(db, "a").map(item => item.id));
  clearSessionHistory(db, "a");
  assert.equal(listSessionHistory(db, "a").length, 0);
  assert.equal(listSessionHistory(db, "b").length, 1);
  assert.equal(db.prepare("SELECT count(*) AS n FROM session WHERE expiresAt > ?").get(past).n, 2);
});
