import assert from "node:assert/strict";
import test from "node:test";
import {
  emptyProfile, hasFullNameUsername, profileUsername, profileUsernameMode, suggestUsername,
} from "../app/settings/profile-details.ts";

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

test("automatic handles follow the first name through edits and later saves", () => {
  const saved = { details: { ...profile, username: "marcus" } };
  const mode = profileUsernameMode(saved);
  assert.equal(mode, "firstName");
  for (const firstName of ["Marc", "Mar", "Marcus", "Tom"]) {
    assert.equal(profileUsername(saved, { ...saved.details, firstName }, mode), firstName.toLowerCase());
  }
  const next = { details: { ...profile, firstName: "Tom", username: "tom" }, usernameMode: mode };
  assert.equal(profileUsername(next, { ...next.details, firstName: "Tomas" }, profileUsernameMode(next)), "tomas");
});

test("an older, longer handle can be corrected without renaming on an email edit", () => {
  const saved = { details: { ...profile, firstName: "Mar", username: "marcusss" } };
  const mode = profileUsernameMode(saved);
  assert.equal(profileUsername(saved, saved.details, mode), "mar");
  assert.equal(profileUsername(saved, { ...saved.details, email: "m@example.test" }, mode), "marcusss");
  assert.equal(saved.details.username, "marcusss");
});

test("a chosen username stays custom even if it matches an earlier first name", () => {
  for (const username of ["marcus", "marcusss", "marcus_rivera", "marcus_2"]) {
    const saved = { details: { ...profile, username }, usernameMode: "custom" };
    const edited = { ...saved.details, firstName: "Sam" };
    assert.equal(profileUsername(saved, edited, profileUsernameMode(saved)), username);
    assert.equal(profileUsername(saved, edited, "firstName"), "sam");
  }
  for (const username of ["design", "marcus_studio", "marcus_2"]) {
    assert.equal(profileUsernameMode({ details: { ...profile, username } }), "custom");
  }
});
