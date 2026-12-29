import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { registerHooks } from "node:module";
import { matchesText, readInterrupted, readMode } from "../app/build/chat-state.ts";

const resolver = registerHooks({
  resolve(name, context, next) {
    return next(["./model", "../projects/website-code-data"].includes(name) ? name + ".ts" : name, context);
  },
});
const { teamCopies } = await import("../app/studio/team-copies.ts");
resolver.deregister();

test("composer restores valid modes and keeps recovery text only", () => {
  for (const mode of ["ask", "plan", "build"]) {
    assert.equal(readMode(mode), mode);
    const entry = { mode, prompt: "Finish header", photo: true };
    assert.deepEqual(readInterrupted(JSON.stringify({ ...entry, src: "image goes here" })), entry);
  }
  for (const input of [null, "", "!", "[]", "null", ...[
    { mode: "plan", prompt: "  " }, { mode: "other", prompt: "hello" },
    { mode: "ask", prompt: "a".repeat(4001) },
  ].map(item => JSON.stringify(item))]) assert.equal(readInterrupted(input), undefined);
});

test("search matches all words across a request and its answer", () => {
  const text = ["Change the footer", "Contact added"];
  assert(matchesText("   CONTACT  footer  ", text));
  assert(!matchesText("footer header", text));
  assert(matchesText("", text));
});

function setup(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec("CREATE TABLE user(id TEXT PRIMARY KEY, email TEXT UNIQUE, emailVerified INTEGER)");
  for (const id of ["owner", "editor", "outsider", "unverified"]) {
    db.prepare("INSERT INTO user VALUES (?,?,?)").run(id, id + "@example.test", Number(id !== "unverified"));
  }
  return (user, action, data) => teamCopies(db, user, { ...data, action });
}

const files = [{ path:"index.html", text:"<h1>Studio</h1>" }];
const share = { email:"editor@example.test", title:"Studio", source:"project-a", files };

test("only eligible teammates can access shared files and no chat or local state is shared", t => {
  const api = setup(t);
  for (const email of ["owner", "unverified", "other"]) {
    assert.throws(() => api("owner", "teamStart", { ...share, email: email + "@example.test" }));
  }
  assert.throws(() => api("owner", "teamStart", { ...share, files: [...files, { path:"../index.html", text:"bad" }] }));
  const ref = api("owner", "teamStart", { ...share, chat: "local", files: [{ ...files[0], extra:"local" }] });
  assert.throws(() => api("owner", "teamStart", share), { status:409 });
  assert.deepEqual(api("editor", "teamCopy", ref), { ...ref, title:"Studio", files });
  assert.equal(api("editor", "teamCopies")[0].owned, 0);
  assert.equal(api("owner", "teamCopies")[0].owned, 1);
  assert.equal(api("editor", "teamCopies")[0].files, undefined);
  assert.deepEqual(api("outsider", "teamCopies"), []);
  for (const action of ["teamCopy", "teamUpdate", "teamEnd"]) {
    assert.throws(() => api("outsider", action, { ...ref, files }), { status:404 });
  }
});

test("team updates reject stale versions, invalid files and access after removal", t => {
  const api = setup(t);
  const first = api("owner", "teamStart", share);
  const next = [{ path:"index.html", text:"<h1>Updated</h1>" }];
  const second = api("editor", "teamUpdate", { ...first, files:next });
  assert.equal(second.version, 2);
  assert.throws(() => api("owner", "teamUpdate", { ...first, files }), { status:409 });
  assert.throws(() => api("owner", "teamUpdate", { ...second, files:[] }));
  assert.deepEqual(api("owner", "teamCopy", first).files, next);
  assert.equal(api("owner", "teamUpdate", { ...second, files }).version, 3);
  assert(api("owner", "teamEnd", second).ended);
  assert.throws(() => api("editor", "teamCopy", first), { status:404 });
  assert.deepEqual(api("owner", "teamCopies"), []);
  assert.deepEqual(api("editor", "teamCopies"), []);
});
