import test from "node:test";
import assert from "node:assert/strict";
import { suggestProjectName, encodeDraft, decodeDraft } from "../app/build/draft-title.ts";

test("a short project name comes from the brief without an extra request", () => {
  assert.equal(suggestProjectName("Create a photography portfolio for Luma Studio. Include a gallery."), "Luma Studio");
  assert.equal(suggestProjectName('Build a website called "Fern & Bay" with a booking form'), "Fern & Bay");
  assert.equal(suggestProjectName("Create a bakery website with a menu"), "Bakery website");
  assert.equal(suggestProjectName(""), "Untitled project");
  assert.ok(suggestProjectName("x".repeat(120)).length <= 54);
});

test("existing plain text, including a JSON prompt, stays intact", () => {
  for (const prompt of ["An existing brief", '{"name":"sample","prompt":"test"}']) {
    assert.deepEqual(decodeDraft(prompt), { prompt, name: "" });
    assert.equal(encodeDraft(prompt, ""), prompt);
  }
});

test("a title and the complete brief survive one storage round trip", () => {
  for (const prompt of ["", "First line\nSecond line", "x".repeat(4000)]) {
    const name = "Studio · Client work";
    assert.deepEqual(decodeDraft(encodeDraft(prompt, name)), { prompt, name });
  }
});
