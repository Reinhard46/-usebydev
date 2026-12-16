import test from "node:test";
import assert from "node:assert/strict";
import { changeRepository, githubRepository, restoreRepository, sameRepository } from "../app/github/repository-url.ts";

const first = "https://github.com/example/books";
const second = "https://github.com/example/store";
const original = { id: "example", name: "Books", repository: first, skills: { disabled: ["preview"] } };

test("link changes preserve unrelated project fields and leave the original intact", () => {
  const updated = changeRepository(original, first, second + "/");
  assert.deepEqual(updated, { ...original, repository: second });
  assert.equal(original.repository, first);
  assert.equal(changeRepository(updated, second, undefined).repository, undefined);
});

test("an older edit cannot replace or remove a newly linked repository", () => {
  assert.equal(changeRepository(original, second, undefined), "conflict");
  assert.equal(changeRepository(original, undefined, second), "conflict");
  assert.equal(changeRepository({ ...original, repository: undefined }, first, second), "conflict");
});

test("equivalent saved links do not produce another write", () => {
  for (const value of [first, first + "/", first.toUpperCase(), " " + first + " "]) {
    assert.ok(sameRepository(first, value));
    assert.equal(changeRepository(original, first, value), "unchanged");
  }
  assert.ok(!sameRepository(first, second));
});

test("invalid URLs are rejected on save and omitted during restore", () => {
  for (const value of ["invalid link", "https://example.org/demo", "https://github.com/owner", first + "/issues", first + "?view=demo"]) {
    assert.equal(githubRepository(value), undefined);
    assert.equal(changeRepository(original, first, value), "invalid");
    const source = { ...original, repository: value };
    assert.deepEqual(restoreRepository(source), { ...original, repository: undefined });
    assert.equal(source.repository, value);
  }
});

test("valid links survive restore and a damaged saved link can be repaired", () => {
  assert.deepEqual(restoreRepository(original), original);
  assert.deepEqual(restoreRepository({ ...original, repository: first + "/" }), original);
  const damaged = { ...original, repository: "invalid" };
  assert.deepEqual(changeRepository(damaged, "invalid", first), original);
  assert.equal(changeRepository(damaged, "invalid", undefined).repository, undefined);
});
