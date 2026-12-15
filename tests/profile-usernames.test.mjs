import assert from "node:assert/strict";
import test from "node:test";
import { emptyProfile, hasFullNameUsername, suggestUsername } from "../app/settings/profile-details.ts";

const profile = { ...emptyProfile, firstName: "Marcus", lastName: "Rivera" };

test("a saved full-name handle can be shortened even if its first name was incomplete", () => {
  for (const username of ["marcus_rivera", "marcu_rivera"]) {
    const saved = { ...profile, username };
    assert.ok(hasFullNameUsername(saved));
    assert.equal(suggestUsername(saved), "marcus");
  }
});

test("a surname or a shared first name alone does not identify an old full-name handle", () => {
  for (const username of ["marcus", "marcus_2", "marcus_design", "studio_rivera", "marcu_studio"]) {
    assert.equal(hasFullNameUsername({ ...profile, username }), false);
  }
});

test("the suggestion never falls back to the surname or an email address", () => {
  assert.equal(suggestUsername({ ...profile, firstName: "Élodie" }), "elodie");
  assert.equal(suggestUsername({ ...profile, firstName: "" }), "");
  assert.equal(suggestUsername({ ...profile, firstName: "name@example.com" }), "");
});
