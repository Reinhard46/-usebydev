import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { accountProtection } from "../app/auth/account-protection.ts";

// Exercise the middleware against isolated accounts. The actual authenticator
// and local mail transport are covered separately in browser testing.
async function fixture(t, enabled) {
  const database = new DatabaseSync(":memory:");
  t.after(() => database.close());
  const password = randomUUID();
  const checks = [];
  const auth = betterAuth({
    database, baseURL: "http://localhost:3000", secret: randomUUID() + randomUUID(),
    emailAndPassword: { enabled: true },
    user: {
      additionalFields: { twoFactorEnabled: { type: "boolean", input: false, defaultValue: enabled } },
      deleteUser: { enabled: true },
    },
    plugins: [accountProtection(async (_headers, supplied, factor) => {
      assert.equal(supplied, password);
      checks.push(factor);
    }, async () => assert.fail("Unexpected message"))],
  });
  const migrations = await getMigrations(auth.options);
  await migrations.runMigrations();
  const response = await auth.api.signUpEmail({
    body: { name: "Test User", email: "test@example.test", password }, asResponse: true,
  });
  assert.ok(response.ok);
  const headers = new Headers({ cookie: response.headers.getSetCookie().map(c => c.split(";")[0]).join("; ") });
  return { api: auth.api, headers, password, checks };
}

test("account deletion with two factors requires fresh confirmation for that action", async t => {
  const { api, headers, password, checks } = await fixture(t, true);
  const remove = () => api.deleteUser({ headers, body: { password } });
  await assert.rejects(remove, /Confirm your identity/);
  const body = { action: "/delete-user", password };
  await assert.rejects(api.confirmAccountAction({ headers, body }), /authenticator or recovery/);
  const { proof } = await api.confirmAccountAction({ headers, body: { ...body, code: "sample-recovery", recovery: true } });
  assert.deepEqual(checks, [{ code: "sample-recovery", recovery: true }]);
  headers.set("x-account-confirmation", proof);
  await remove();
  assert.equal(await api.getSession({ headers }), null);
});

test("an email confirmation is scoped to the requested action", async t => {
  const { api, headers, password } = await fixture(t, true);
  const { proof } = await api.confirmAccountAction({ headers, body: {
    action: "/email-otp/change-email", password, code: "123456", newEmail: "new@example.test",
  } });
  headers.set("x-account-confirmation", proof);
  await assert.rejects(api.deleteUser({ headers, body: { password } }), /Confirm your identity/);
  assert.ok(await api.getSession({ headers }));
});

test("password-only accounts still confirm their password for email changes", async t => {
  const { api, headers, password, checks } = await fixture(t, false);
  const { proof } = await api.confirmAccountAction({ headers, body: {
    action: "/email-otp/change-email", password, newEmail: "new@example.test",
  } });
  assert.ok(proof);
  assert.deepEqual(checks, [undefined]);
});
