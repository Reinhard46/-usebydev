import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { packageNotices } from "../app/settings/legal-notices.server.ts";
import {
  legalDocumentFromSlug, legalDocumentHref, legalDocumentIds, readAcceptance, readLegalSummary, readLegalReader,
} from "../app/settings/legal-data.ts";
import { readContact } from "../app/settings/legal-contact-data.ts";

const digest = "a".repeat(64);
const terms = { version: "2026-01", digest };

test("every legal link has a matching reader", () => {
  for (const id of legalDocumentIds) {
    assert.equal(legalDocumentFromSlug(legalDocumentHref(id).split("/").at(-1)), id);
  }
  assert.equal(legalDocumentFromSlug("missing"), undefined);
});

test("only valid document metadata can appear as published", () => {
  const summary = { documents: { terms }, packageCount: 25 };
  assert.deepEqual(readLegalSummary(summary), summary);
  const draft = { documents: {}, packageCount: 0 };
  assert.deepEqual(readLegalSummary(draft), draft);
  for (const item of [null, [], {}, { digest }, { ...terms, version: " " },
    { ...terms, version: "x".repeat(81) }, { ...terms, digest: "short" }]) {
    assert.throws(() => readLegalSummary({ ...summary, documents: { terms: item } }));
  }
  for (const item of [null, {}, { ...summary, documents: [] }, { ...summary, packageCount: -1 },
    { ...summary, packageCount: 0.5 }]) assert.throws(() => readLegalSummary(item));
});

test("acceptance must match the signed-in account, reviewed text and timestamp", () => {
  const record = { accountId: "one", digest, acceptedAt: "2026-01-01T12:00:00.000Z" };
  assert.deepEqual(readAcceptance(record, "one", digest), record);
  assert.equal(readAcceptance({ ...record, acceptedAt: null }, "one", digest).acceptedAt, null);
  assert.throws(() => readAcceptance(record, "two", digest));
  assert.throws(() => readAcceptance(record, "one", "b".repeat(64)));
  for (const acceptedAt of [undefined, true, 1, "invalid", "2026-02-30T00:00:00.000Z"]) {
    assert.throws(() => readAcceptance({ ...record, acceptedAt }, "one", digest));
  }
});

test("guest requests validate messages and still read existing reply requests", () => {
  const data = { email: "person@example.invalid", topic: "privacy", requestId: "10000000-0000-4000-8000-000000000000" };
  assert.deepEqual(readContact({ ...data, email: " person@example.invalid ", other: 3 }), data);
  assert.deepEqual(readContact({ ...data, message: null }), data);
  assert.deepEqual(readContact({ ...data, message: " Help\nplease " }), { ...data, message: "Help\nplease" });
  assert.equal(readContact({ ...data, message: "a".repeat(2000) }).message.length, 2000);
  for (const message of ["", "  ", "a".repeat(2001), {}, 1, "a\0b"]) {
    assert.equal(readContact({ ...data, message }), null);
  }
  for (const changes of [{ email: "invalid" }, { email: "one@example.invalid,two@example.invalid" },
    { email: "test@example.invalid\n" + "another" }, { topic: "constructor" }, { topic: "unknown" },
    { requestId: "bad" }, { requestId: null }]) assert.equal(readContact({ ...data, ...changes }), null);
});

test("every direct dependency has version, license and readable notices", () => {
  const { packages } = JSON.parse(readFileSync(new URL("../package-lock.json", import.meta.url), "utf8"));
  const missing = Object.keys(packages[""].dependencies).filter((name) => {
    const { version, license } = packages["node_modules/" + name] ?? {};
    return !version || !license || !packageNotices(name, version, license).some(({ text }) => text.trim());
  });
  assert.equal(missing.length, 0, "Review missing direct dependency metadata and notices before release");
});

test("reader rejects stale and malformed documents before replacing the current view", () => {
  const published = { id: "terms", document: { ...terms, text: "Example" }, packages: [] };
  assert.deepEqual(readLegalReader(published, "terms"), published);
  assert.throws(() => readLegalReader(published, "privacy"));
  for (const document of [{ ...terms, text: " " }, { text: "Missing version" }, undefined]) {
    assert.throws(() => readLegalReader({ ...published, document }, "terms"));
  }
  const draft = { id: "privacy", document: null, packages: [] };
  assert.deepEqual(readLegalReader(draft, "privacy"), draft);
  const license = { name: "example", version: "1", license: "MIT", notices: [{ file: "LICENSE", text: "Example" }] };
  const inventory = { id: "licenses", document: null, packages: [license] };
  assert.deepEqual(readLegalReader(inventory, "licenses"), inventory);
  assert.throws(() => readLegalReader({ ...inventory, packages: [{ ...license, notices: [{}] }] }, "licenses"));
  assert.throws(() => readLegalReader({ ...draft, packages: [license] }, "privacy"));
});
