import assert from "node:assert/strict";
import test from "node:test";
import { briefLimit, joinBrief, readBriefText } from "../app/build/brief-text.ts";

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
