import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { brandBrief, fileType } from "../app/studio/resources.ts";

const hooks = registerHooks({
  resolve(name, ctx, next) {
    return next(["./database", "./model", "./resources"].includes(name) ? name + ".ts" : name, ctx);
  },
});
const { resources } = await import("../app/studio/resource-store.ts");
const { initialize } = await import("../app/studio/database.ts");
hooks.deregister();

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(
    "PRAGMA foreign_keys=ON; CREATE TABLE user(id TEXT PRIMARY KEY); INSERT INTO user(id) VALUES ('first'),('second');",
  );
  initialize(db);
  const perform = (action, item, data, owner = "first") =>
    resources(db, owner, { action, item, data, id: item?.id });
  return { db, perform };
}

const asset = { id: "a", kind: "asset", version: 0, name: "Logo", file: { filename: "logo.svg" } };
const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>').toString("base64");
const brand = {
  id: "b",
  kind: "brand",
  version: 0,
  name: "Studio",
  primary: "#123456",
  secondary: "#112233",
  logo: "a",
  tone: "Warm",
  style: "Bold",
  typography: "Inter",
};
const prompt = { id: "p", kind: "prompt", version: 0, name: "Intro", text: "Add an intro", folder: "Content" };

test("creative files, prompts and logo references stay with their authenticated owner", (t) => {
  const { db, perform } = fixture(t);
  const saved = perform("saveResource", asset, svg);
  perform("saveResource", prompt);
  assert.equal(saved.file.type, "image/svg+xml");
  assert.equal(perform("resources").length, 2);
  assert.deepEqual(perform("resources", null, null, "second"), []);
  assert.throws(() => perform("readResource", saved, null, "second"), { status: 404 });
  assert.throws(() => perform("deleteResource", saved, null, "second"), { status: 409 });
  assert.throws(() => perform("saveResource", brand, null, "second"));
  const kit = perform("saveResource", brand);
  for (const section of ["#123456", "#112233", "Inter", "Warm", "Bold", "Studio"])
    assert.ok(brandBrief(kit).includes(section));
  assert.throws(() => perform("deleteResource", saved));
  perform("deleteResource", kit);
  assert.equal(perform("readResource", asset).data, svg);
  assert.ok(!JSON.stringify(perform("resources")).includes(svg));
  db.exec("DELETE FROM user WHERE id='first'");
  assert.deepEqual(perform("resources"), []);
});

test("stale edits and deletes never overwrite a newer saved version", (t) => {
  const { perform } = fixture(t);
  const old = perform("saveResource", prompt);
  const updated = perform("saveResource", { ...old, text: "A new idea", favorite: true });
  assert.throws(() => perform("saveResource", old), { status: 409 });
  assert.throws(() => perform("deleteResource", old), { status: 409 });
  assert.deepEqual(perform("resources"), [updated]);
  perform("deleteResource", updated);
  assert.throws(() => perform("saveResource", updated), { status: 409 });
  assert.deepEqual(perform("resources"), []);
});

test("limits and supported types are enforced before writing", (t) => {
  const { perform } = fixture(t);
  for (const filename of ["file.html", "script.js", "bad", "bad.constructor", "bad.__proto__"])
    assert.equal(fileType(filename), "");
  for (const filename of ["mark.svg", "Photo.JPG", "notes.md", "shape.woff2", "clip.mp4", "report.pdf"])
    assert.ok(fileType(filename));
  assert.throws(() => perform("saveResource", { ...prompt, text: "x".repeat(4001) }));
  assert.throws(() => perform("saveResource", { ...brand, logo: "", primary: "not a colour" }));
  assert.throws(() => perform("saveResource", asset, ""));
  assert.throws(() => perform("saveResource", { ...asset, file: { filename: "../icon.svg" } }, svg));
  assert.throws(() => perform("saveResource", asset, Buffer.alloc(4 * 1024 * 1024 + 1).toString("base64")));
  assert.deepEqual(perform("resources"), []);
});
