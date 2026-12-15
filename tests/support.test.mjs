import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { initializeSupportTables, matchesAccount, supportStore } from "../app/auth/support-store.ts";
import { initializeNotificationTables, listAccountNotices, dismissAccountNotice } from "../app/auth/notification-feed.ts";
import { readInbox, readConversation, combineThread, displayTime } from "../app/settings/support-data.ts";

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE user(id TEXT PRIMARY KEY, email TEXT, platformRole TEXT);
    INSERT INTO user VALUES ('one', 'one@example.test', NULL), ('two', 'two@example.test', NULL), ('staff', 'staff@example.test', 'owner');
    CREATE TABLE usebydev_account_audit(id TEXT PRIMARY KEY, userId TEXT, action TEXT, outcome TEXT, createdAt TEXT);
  `);
  initializeSupportTables(db);
  initializeNotificationTables(db);
  const store = supportStore(db, "owner");
  const id = randomUUID();
  store.create("one", id, "Subject", "First", null);
  return { db, store, id };
}

test("Support rejects missing and stale account identities", () => {
  assert.ok(matchesAccount("one", "one"));
  for (const candidate of ["two", "", undefined, null]) assert.equal(matchesAccount("one", candidate), false);
});

test("Support separates inboxes and checks owner access on every operation", t => {
  const { db, store, id } = fixture(t);
  assert.deepEqual(store.inbox("two", new URLSearchParams()).tickets, []);
  assert.equal(store.inbox("one", new URLSearchParams()).teamTickets, undefined);
  assert.throws(() => store.thread("two", id), { status: "NOT_FOUND" });
  assert.throws(() => store.reply("two", id, false, randomUUID(), "other"), { status: "NOT_FOUND" });
  assert.throws(() => store.reply("one", id, true, randomUUID(), "other"), { status: "FORBIDDEN" });
  assert.throws(() => store.resolve("two", id, false, true), { status: "NOT_FOUND" });
  assert.equal(store.thread("staff", id).asTeam, true);
  db.exec("UPDATE user SET platformRole = NULL WHERE id = 'staff'");
  assert.throws(() => store.thread("staff", id), { status: "NOT_FOUND" });
  assert.equal(store.thread("one", id).messages.length, 1);
});

test("Lost confirmations and edited retries leave one ticket and one copy of the reply", t => {
  const { store, id } = fixture(t);
  assert.equal(store.create("one", id, "Subject", "First", null).previousSubmission, false);
  assert.equal(store.create("one", id, "Edited", "More", null).previousSubmission, true);
  assert.throws(() => store.create("two", id, "Other", "Other", null), { status: "NOT_FOUND" });
  const req = randomUUID();
  store.reply("one", id, false, req, "More");
  assert.equal(store.reply("one", id, false, req, "More").previousSubmission, false);
  assert.equal(store.reply("one", id, false, req, "Changed").previousSubmission, true);
  assert.deepEqual(store.thread("one", id).messages.map(m => m.body), ["First", "More"]);
});

test("Resolution is persistent and distinct from viewing, reopening and replying", t => {
  const { store, id, db } = fixture(t);
  store.resolve("one", id, false, true);
  initializeSupportTables(db);
  assert.ok(store.thread("one", id).ticket.resolvedAt);
  assert.equal(store.inbox("staff", new URLSearchParams("filter=resolved")).teamTickets.length, 1);
  assert.equal(store.inbox("staff", new URLSearchParams("filter=team")).teamTickets.length, 0);
  assert.throws(() => store.reply("one", id, false, randomUUID(), "More"), { status: "CONFLICT" });
  store.resolve("one", id, false, false);
  assert.equal(store.thread("one", id).ticket.resolvedAt, null);
  assert.equal(store.reply("staff", id, true, randomUUID(), "Thanks").ticket.waitingOn, "customer");
  store.resolve("staff", id, true, true);
  db.exec("DELETE FROM user WHERE id = 'one'");
  for (const table of ["ticket", "message", "resolution"]) {
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM usebydev_support_" + table).get().n, 0);
  }
});

test("Team alerts follow new requests and follow-ups without exposing them to other customers", t => {
  const { store, db, id } = fixture(t);
  store.reply("staff", id, true, randomUUID(), "Help");
  store.reply("one", id, false, randomUUID(), "Follow-up");
  assert.equal(listAccountNotices(db, "one").length, 1);
  assert.equal(listAccountNotices(db, "two").length, 0);
  const incoming = listAccountNotices(db, "staff", true);
  assert.deepEqual(incoming.map(n => n.title).sort(), ["Customer replied", "New support ticket"]);
  assert.ok(incoming.every(n => n.ticketId === id));
  dismissAccountNotice(db, "staff", incoming[0].id, true);
  assert.equal(listAccountNotices(db, "staff", true).length, 1);
  assert.equal(store.thread("one", id).messages.length, 3);
});

test("Support lists page results and skip unchanged payloads", t => {
  const { store } = fixture(t);
  for (let n = 0; n < 20; n++) store.create("one", randomUUID(), "Subject", "Hello", null);
  const first = store.inbox("one", new URLSearchParams());
  const second = store.inbox("one", new URLSearchParams("page=1"));
  assert.equal(first.tickets.length, 20);
  assert.equal(first.more, true);
  assert.equal(second.more, false);
  assert.equal(new Set([...first.tickets, ...second.tickets].map(ticket => ticket.id)).size, 21);
  assert.deepEqual(store.inbox("one", new URLSearchParams(), first.version), { accountId: "one", unchanged: true });
});

test("Conversations fetch older pages and only new replies on refresh", t => {
  const { store, id } = fixture(t);
  for (let n = 0; n < 22; n++) store.reply("one", id, false, randomUUID(), String(n));
  const latest = store.thread("one", id);
  const older = store.thread("one", id, new URLSearchParams("before=" + latest.messages[0].id));
  assert.equal(latest.messages.length, 20);
  assert.equal(older.messages.length, 3);
  assert.ok(latest.older && !older.older);
  const history = combineThread(latest, older, true);
  const query = new URLSearchParams("after=" + latest.messages.at(-1).id);
  assert.equal(store.thread("one", id, query).messages.length, 0);
  store.reply("staff", id, true, randomUUID(), "New answer");
  const delta = store.thread("one", id, query);
  assert.equal(delta.messages.length, 1);
  const updated = combineThread(history, delta);
  assert.equal(combineThread(updated, delta).messages.length, 24);
  assert.equal(updated.messages.at(-1).body, "New answer");
});

test("Damaged ticket rows are skipped and invalid times cannot break Support", t => {
  const { store, id } = fixture(t);
  const thread = store.thread("one", id);
  assert.equal(readInbox({ tickets: [null, {}, thread.ticket] }).tickets.length, 1);
  assert.throws(() => readConversation({ ...thread, messages: null }));
  assert.throws(() => readConversation(thread, randomUUID()));
  assert.equal(displayTime("bad date", new Intl.DateTimeFormat()), "Time unavailable");
});

test("Replies and status changes cannot skip a page of incoming messages", t => {
  const { store } = fixture(t);
  for (const count of [19, 20, 21, 22, 40, 65]) {
    for (const action of ["reply", "resolve"]) {
      const id = randomUUID();
      let visible = store.create("one", id, "Subject", "Initial message", null);
      const expected = ["Initial message"];
      for (let n = 0; n < count; n++) {
        const text = "Incoming " + n;
        store.reply("staff", id, true, randomUUID(), text);
        expected.push(text);
      }

      const saved = action === "reply"
        ? store.reply("one", id, false, randomUUID(), "My reply")
        : store.resolve("one", id, false, true);
      if (action === "reply") expected.push("My reply");
      visible = combineThread(visible, saved);
      assert.equal(!!visible.ticket.resolvedAt, action === "resolve");
      // Simulate retrying the refresh from the last message actually displayed.
      do {
        const query = new URLSearchParams({ after: String(visible.messages.at(-1).id) });
        visible = combineThread(visible, store.thread("one", id, query));
      } while (visible.newer);
      assert.deepEqual(visible.messages.map(message => message.body), expected);
      assert.equal(visible.older, false);
    }
  }
});

test("An older page and a concurrent reply both survive a history retry", t => {
  const { store, id } = fixture(t);
  for (let n = 0; n < 24; n++) store.reply("staff", id, true, randomUUID(), String(n));
  const page = store.thread("one", id);
  const before = new URLSearchParams({ before: String(page.messages[0].id) });
  const earlier = store.thread("one", id, before);
  const saved = store.reply("one", id, false, randomUUID(), "Latest");
  const merged = combineThread(combineThread(page, saved), earlier, true);
  assert.equal(merged.messages.length, 26);
  assert.equal(merged.older, false);
  assert.equal(merged.messages.at(-1).body, "Latest");
  assert.equal(merged.ticket.waitingOn, "team");
  assert.deepEqual(combineThread(combineThread(page, earlier, true), saved), merged);
});
