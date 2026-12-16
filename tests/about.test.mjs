import test from "node:test";
import assert from "node:assert/strict";
import { readAboutView, releaseNotes, suggestedSubject } from "../app/settings/about-data.ts";

test("About restores only the four public disclosure flags", () => {
  const closed = { system: false, history: false, problem: false, feature: false };
  assert.deepEqual(readAboutView(undefined), closed);
  assert.deepEqual(readAboutView({ system: "true", history: 1, feature: [], manual: true }), closed);
  assert.deepEqual(readAboutView({ problem: true, feature: true, text: "sample" }),
    { ...closed, problem: true, feature: true });
});

test("Support suggests only known About topics and keeps general tickets blank", () => {
  assert.equal(suggestedSubject("feature"), "Feature suggestion");
  assert.equal(suggestedSubject("problem"), "Problem report");
  for (const other of [undefined, {}, null, "contact", "other"]) assert.equal(suggestedSubject(other), "");
});

test("About promotes the latest release and retains the older entries", () => {
  const sample = ["2026-08-01", "2026-12-01", "2026-10-01"].map(date => ({ date, changes: [] }));
  const notes = releaseNotes(sample);
  assert.equal(notes.latest.date, "2026-12-01");
  assert.deepEqual(notes.history.map(entry => entry.date), ["2026-10-01", "2026-08-01"]);
  assert.equal(sample[0].date, "2026-08-01");
  const { latest, history } = releaseNotes();
  const dates = new Set();
  for (const release of [latest, ...history]) {
    assert.equal(new Date(release.date).toISOString().slice(0, 10), release.date);
    assert(!dates.has(release.date));
    dates.add(release.date);
    assert(release.changes.length);
    assert.equal(new Set(release.changes.map(change => change.page)).size, release.changes.length);
  }
});
