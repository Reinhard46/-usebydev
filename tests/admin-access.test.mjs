import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { isSettingsPage } from "../app/settings/settings-pages.ts";

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier === "../connections/types" ? specifier + ".ts" : specifier, context);
  },
});
const { isAdminDestination } = await import("../app/admin/destinations.ts");
hooks.deregister();

test("Builder settings keep Connectors and exclude platform keys", () => {
  assert.equal(isSettingsPage("connectors"), true);
  assert.equal(isSettingsPage("about"), true);
  assert.equal(isSettingsPage("api-keys"), false);
});

test("admin sign-in restores only known local provider destinations", () => {
  for (const provider of ["openai", "stripe", "senditto"]) {
    assert.equal(isAdminDestination("/admin/api-keys?provider=" + provider), true);
  }
  for (const path of [
    "//example.org/admin",
    "https://example.org/admin/api-keys",
    "/admin/api-keys?provider=other",
    "/admin/api-keys?provider=openai&next=//example.org",
    "/settings/api-keys",
  ]) {
    assert.equal(isAdminDestination(path), false);
  }
});

test("All grouped owner navigation destinations survive sign-in", () => {
  for (const page of [
    "users-teams", "projects", "deployments", "support", "database", "api-keys", "backups",
    "system-health", "billing-usage", "plans-credits", "roles-access", "sessions", "audit-log",
  ]) {
    assert.equal(isAdminDestination("/admin/" + page), true, page);
  }
  for (const path of [
    "/admin/__proto__", "/admin/toString", "/admin/database/extra", "/admin/unknown",
    "/admin/../settings", "/admin//support", "/admin/support?next=/settings", "//admin/support",
  ]) {
    assert.equal(isAdminDestination(path), false, path);
  }
});
