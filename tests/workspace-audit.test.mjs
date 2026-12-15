import assert from "node:assert/strict";
import test from "node:test";
import {
  auditDays, auditRequestState, auditTimeOptions, inAuditPeriod, resolveAuditProject,
} from "../app/settings/audit-data.ts";
import { ownedProjectIds, rememberNewProject } from "../app/build/project-audit.ts";

test("account access loss and temporary failures have separate recovery paths", () => {
  assert.equal(auditRequestState(200), "ready");
  assert.equal(auditRequestState(401), "signed-out");
  for (const status of [204, 403, 429, 500, 503]) {
    assert.equal(auditRequestState(status), "unavailable");
  }
});

test("a missing project always returns to account activity", () => {
  const projects = [{ id: "first" }, { id: "second" }];
  assert.equal(resolveAuditProject("", projects), "");
  assert.equal(resolveAuditProject("*", projects), "*");
  assert.equal(resolveAuditProject("first", projects), "first");
  assert.equal(resolveAuditProject("missing", projects), "");
  assert.equal(resolveAuditProject("first", []), "");
  assert.equal(resolveAuditProject("*", []), "");
});

test("time boundaries use the server snapshot, including the first UTC midnight", () => {
  const through = "2026-03-30T01:30:00.000Z";
  for (const range of ["7", "30", "90"]) {
    const days = auditDays(range, through.slice(0, 10));
    assert.equal(days.length, Number(range));
    const start = Date.parse(days[0] + "T00:00:00Z");
    assert.equal(inAuditPeriod(start - 1, days[0], through), false);
    assert.equal(inAuditPeriod(start, days[0], through), true);
    assert.equal(inAuditPeriod(Date.parse(through), days[0], through), true);
    assert.equal(inAuditPeriod(Date.parse(through) + 1, days[0], through), false);
    assert.equal(inAuditPeriod(NaN, days[0], through), false);
  }
  const formatted = new Intl.DateTimeFormat("en-GB", auditTimeOptions);
  assert.equal(formatted.resolvedOptions().timeZone, "UTC");
  assert.match(formatted.format(new Date(through)), /01:30/);
});

test("shared-browser activity excludes guest, legacy and other accounts’ projects", async () => {
  const storage = new Map();
  let user;
  const stubs = {
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    window: new EventTarget(),
    fetch: async () => ({ ok: true, json: async () => user && { user } }),
  };
  const descriptors = Object.getOwnPropertyDescriptors(globalThis);
  try {
    for (const [key, value] of Object.entries(stubs)) {
      Object.defineProperty(globalThis, key, { value, configurable: true });
    }
    const ids = ["legacy", "guest", "first", "second"];
    await rememberNewProject("guest");
    user = { id: "first-user" };
    await rememberNewProject("first");
    user = { id: "second-user" };
    await rememberNewProject("first");
    await rememberNewProject("second");
    assert.deepEqual([...await ownedProjectIds("first-user", ids)], ["first"]);
    assert.deepEqual([...await ownedProjectIds("second-user", ids)], ["second"]);
    assert.equal(storage.size, 2);
    for (const value of storage.values()) assert.match(value, /^[0-9a-f]{64}$/);
  } finally {
    for (const key of Object.keys(stubs)) {
      if (descriptors[key]) Object.defineProperty(globalThis, key, descriptors[key]);
      else delete globalThis[key];
    }
  }
});
