import assert from "node:assert/strict";
import test from "node:test";
import { briefLimit, joinBrief, joinDictation, readBriefText } from "../app/build/brief-text.ts";

test("imports keep the final requirement through the limit and reject the whole file above it", async () => {
  for (const size of [3999, 4000, 4001]) {
    const text = "x".repeat(size - 4) + "Last";
    const result = readBriefText(new File([text], "brief.md"));
    if (size <= briefLimit) assert.equal(await result, text);
    else await assert.rejects(result, /4,000/);
  }
  await assert.rejects(readBriefText(new File(["x".repeat(16001)], "brief.txt")), /4,000/);
  await assert.rejects(readBriefText(new File(["  "], "brief.txt")), /empty/);
  await assert.rejects(readBriefText(new File(["text"], "brief.pdf")), /\.txt/);
});

test("adding text preserves both parts even when they need shortening before sending", () => {
  const current = "x".repeat(3999);
  assert.equal(joinBrief("", current), current);
  assert.equal(joinBrief(current, "Last"), current + "\n\nLast");
});

test("restarting dictation continues the current paragraph and respects typed line breaks", () => {
  assert.equal(["can you please do", "what do you think", "is better"].reduce(joinDictation, ""),
    "can you please do what do you think is better");
  assert.equal(joinDictation("First line\n\n", "  Second line"), "First line\n\nSecond line");
  assert.equal(joinDictation("Use blue ", " and green "), "Use blue and green");
  assert.equal(joinDictation("Keep this  ", "  "), "Keep this  ");
  assert.equal(joinDictation("Blue", ", please."), "Blue, please.");
  assert.equal(joinDictation("Update (", "on mobile)"), "Update (on mobile)");
  assert.equal(joinBrief("Typed brief", "Imported file"), "Typed brief\n\nImported file");
});
