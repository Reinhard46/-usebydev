import assert from "node:assert/strict";
import test from "node:test";
import {
  activeSkillInstructions, changeSkills, emptySkills, isProjectSkills, listProjectSkills,
} from "../app/build/project-skills.ts";

const first = { id: "one", name: "Layout", instructions: "Keep the sidebar visible." };
const second = { id: "two", name: "Colour", instructions: "Use neutral colours." };
const saved = { custom: [first, second], disabled: ["one"] };

test("rejects malformed, blank, oversized and ambiguous skills before restore or planning", () => {
  for (const skill of [
    null, { ...first, id: "" }, { ...first, id: "accessibility" }, { ...first, name: " Accessibility " },
    { ...first, name: " " }, { ...first, instructions: "\n" },
    { ...first, name: "a".repeat(61) }, { ...first, instructions: "b".repeat(601) },
    { ...first, id: "two" }, { ...first, name: "COLOUR " },
  ]) {
    const bad = { disabled: [], custom: [skill, second] };
    assert.equal(isProjectSkills(bad), false);
    assert.deepEqual(activeSkillInstructions(bad), []);
  }
  for (const disabled of [["missing"], ["two", "two"], [null]]) {
    assert.equal(isProjectSkills({ ...saved, disabled }), false);
  }
  assert.equal(isProjectSkills({ disabled: [] }), false);
  assert.equal(isProjectSkills({ custom: [{ ...first, name: "Café" }, { ...second, name: "Cafe\u0301" }], disabled: [] }), false);
  assert.equal(listProjectSkills().length, 10);
});

test("stale edits and deletes cannot overwrite changes or resurrect a deleted skill", () => {
  const updated = { ...first, instructions: "Use a compact sidebar." };
  const changed = changeSkills(saved, { type: "edit", before: first, skill: updated });
  assert.deepEqual(changed.custom, [updated, second]);
  for (const change of [{ type: "edit", before: first, skill: first }, { type: "delete", before: first }]) {
    assert.equal(typeof changeSkills(changed, change), "string");
    assert.equal(typeof changeSkills(emptySkills, change), "string");
  }
  assert.deepEqual(saved.custom, [first, second]);
});

test("an edit preserves other changes and switches and a delete clears only its own switch", () => {
  const toggled = changeSkills(saved, { type: "toggle", id: "accessibility", enabled: false });
  const edited = changeSkills(toggled, { type: "edit", before: first, skill: { ...first, name: "Menu" } });
  assert.deepEqual(edited.disabled, ["one", "accessibility"]);
  assert.equal(activeSkillInstructions(edited).some(item => item.includes(first.instructions)), false);
  assert.equal(activeSkillInstructions(edited).some(item => item.includes(second.instructions)), true);
  assert.deepEqual(changeSkills(edited, { type: "delete", before: edited.custom[0] }),
    { disabled: ["accessibility"], custom: [second] });
});

test("rejects duplicate adds, built-in edits, invalid renames and missing switch targets", () => {
  for (const change of [
    { type: "add", skill: first }, { type: "add", skill: { ...first, id: "three", name: "layout " } },
    { type: "delete", before: listProjectSkills()[0] },
    { type: "edit", before: first, skill: { ...first, name: "Accessibility" } },
    { type: "edit", before: first, skill: second }, { type: "toggle", id: "gone", enabled: true },
  ]) assert.equal(typeof changeSkills(saved, change), "string");
});

test("rapid switches leave one final state and do not mutate defaults", () => {
  let next = changeSkills(undefined, { type: "add", skill: first });
  for (let i = 0; i < 11; i++) next = changeSkills(next, { type: "toggle", id: first.id, enabled: i % 2 === 1 });
  assert.deepEqual(next.disabled, [first.id]);
  assert.deepEqual(emptySkills, { disabled: [], custom: [] });
});
