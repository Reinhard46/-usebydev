import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { directoryRows } from "../app/admin/projects/records.ts";
import { mergeProjects, readProjectFile } from "../app/admin/projects/project-directory.ts";

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && !specifier.endsWith(".ts")) specifier += ".ts";
    return nextResolve(specifier, context);
  },
});
const { isAdminDestination } = await import("../app/admin/destinations.ts");
const { initialize } = await import("../app/studio/database.ts");
hooks.deregister();

test("only the exact projects path is a valid sign-in return destination", () => {
  assert.equal(isAdminDestination("/admin/projects"), true);
  for (const invalid of ["/admin/projects?next=/build", "/admin/projects/elsewhere", "//admin/projects"]) {
    assert.equal(isAdminDestination(invalid), false);
  }
});

test("latest backup per account, Studio sites and file publications share a metadata-only list", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE user (id TEXT PRIMARY KEY, email TEXT);
    INSERT INTO user VALUES ('a','first@example.invalid'), ('b','second@example.invalid');`);
  initialize(db);
  assert.deepEqual(directoryRows(db, new Set()), []);
  const save = db.prepare("INSERT INTO studio_backups (owner,id,name,version,data,digest,updated) VALUES (?,?,?,?,?,'fixture',?)");
  const body = (publishedSite) => JSON.stringify({ project: { target: "web", publishedSite, prompt: "fixture" }, draft: "fixture" });
  save.run("a", "shared", "Old", 1, body(), 10);
  save.run("a", "shared", "Current", 2, body("file"), 20);
  save.run("b", "shared", "Another account", 1, body(), 30);
  save.run("a", "linked", "Linked", 1, body("published"), 40);
  save.run("b", "orphan", "Unknown", 1, body("missing"), 50);
  const site = db.prepare("INSERT INTO studio_sites (owner,id,version,site,live,updated,request) VALUES ('a',?,1,?,?,60,?)");
  site.run("published", JSON.stringify({ name: "Already included" }), 1, "first");
  site.run("standalone", JSON.stringify({ name: "Studio project" }), null, "second");
  const rows = directoryRows(db, new Set(["file"]));
  assert.deepEqual(rows.map(r => [r.name, r.status]), [
    ["Studio project", "Draft"], ["Unknown", "Unknown"], ["Linked", "Live"],
    ["Another account", "Draft"], ["Current", "Live"],
  ]);
  db.close();
  for (const row of rows) {
    assert.deepEqual(Object.keys(row).sort(), ["id", "name", "owner", "platform", "source", "status", "updated"]);
  }
});

test("browser projects merge only with the same owner's backups without changing the saved copy", () => {
  const saved = { id: "same", name: "Saved", platform: "web", owner: "first", source: "Backup", status: "Live", updated: 1 };
  const local = [{ id: "same", name: "Copy" }, { id: "new", name: "New", target: "ios", owner: "third" }, null];
  const { projects, damaged } = mergeProjects([saved, { ...saved, owner: "second" }], "first", local);
  assert.equal(damaged, true);
  assert.deepEqual(projects.map(p => [p.name, p.owner, p.status]), [
    ["Saved", "first", "Live"], ["Saved", "second", "Live"], ["New", "first", "Draft"],
  ]);
  assert.equal(projects[2].source, "This browser");
  assert.equal(mergeProjects([saved], "first", null).projects.length, 1);
  assert.equal(local[1].owner, "third");
});

test("backup viewing accepts builder exports and rejects malformed or duplicate records", async () => {
  const file = value => new File([JSON.stringify(value)], "test.json");
  const row = { id: "local", name: "Local app", target: "ios", checkpoints: [{ createdAt: "2026-01-01" }] };
  const [project] = await readProjectFile(file({ projects: [row] }));
  assert.equal(project.platform, "ios");
  assert.equal(project.updated, Date.parse("2026-01-01"));
  assert.equal(project.status, "Draft");
  assert.equal(project.source, "Backup file");
  await assert.rejects(readProjectFile(file({ projects: [row, row] })));
  await assert.rejects(readProjectFile(file({ project: {} })));
});

test("a more recent local edit wins without losing deployment state or merging accounts", () => {
  const saved = { id: "shared", name: "Cloud title", platform: "ios", source: "Backup",
    owner: "first", updated: Date.parse("2026-05-01"), status: "Live" };
  const studio = { ...saved, source: "Studio", name: "Studio title" };
  const local = { id: "shared", name: "Browser title", target: "web", owner: "second",
    updatedAt: "2026-04-01", checkpoints: [{ createdAt: "2026-06-01" }], status: "failed" };
  const { projects } = mergeProjects([saved, studio, { ...saved, owner: "second" }], "first", [local]);
  assert.equal(projects.length, 3);
  const [merged, sameIdSite, otherOwner] = projects;
  assert.equal(merged.name, "Browser title");
  assert.equal(merged.alternateName, "Cloud title");
  assert.equal(merged.source, "This browser");
  assert.equal(merged.updated, Date.parse("2026-06-01"));
  assert.equal(merged.status, "Live");
  assert.equal(merged.owner, "first");
  assert.equal(merged.platform, "web");
  assert.equal(sameIdSite.name, "Studio title");
  assert.equal(otherOwner.name, "Cloud title");
  assert.equal(otherOwner.alternateName, undefined);
  assert.equal(saved.name, "Cloud title");
});

test("dated browser edits win only when newer, and undated names remain available", () => {
  const backup = { id: "id", name: "Remote", platform: "web", source: "Backup",
    owner: "owner", updated: Date.parse("2026-06-01"), status: "Draft" };
  for (const updatedAt of [undefined, "invalid", "2026-05-01", "2026-06-01", "2026-07-01"]) {
    const local = { id: "id", name: "Local", updatedAt, status: "live" };
    const [project] = mergeProjects([backup], "owner", [local]).projects;
    const newer = updatedAt === "2026-07-01";
    assert.equal(project.name, newer ? "Local" : "Remote");
    assert.equal(project.alternateName, newer ? "Remote" : "Local");
    assert.equal(project.status, "Draft");
    assert.equal(project.platform, "web");
  }
});
