import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { initialiseRequestLimits, limitAccountRequest } from "../app/auth/request-limits.ts";

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  initialiseRequestLimits(db);
  const secret = randomUUID();
  return (path, email, time = 0) => limitAccountRequest(db, secret, path, { email }, time);
}

test("Account sign-in limits normalize addresses, isolate users and expire on time", t => {
  const hit = fixture(t);
  const path = "/sign-in/email";
  const email = "member@example.invalid";
  for (let n = 0; n < 10; n++) assert.equal(hit(path, email), 0);
  assert.equal(hit(path, " MEMBER@EXAMPLE.INVALID "), 60);
  assert.equal(hit(path, "other@example.invalid"), 0);
  assert.equal(hit(path, email, 59_999), 1);
  assert.equal(hit(path, email, 60_000), 0);
});

test("Email code and link recovery share a limit, separate from sign-in", t => {
  const hit = fixture(t);
  const email = "member@example.invalid";
  const link = "/request-password-reset";
  const code = "/email-otp/request-password-reset";
  for (const path of [link, code, link, code]) assert.equal(hit(path, email), 0);
  assert.equal(hit(link, email), 600);
  assert.equal(hit(code, email), 600);
  assert.equal(hit("/sign-in/email", email), 0);
  assert.equal(hit(code, email, 600_000), 0);
});
