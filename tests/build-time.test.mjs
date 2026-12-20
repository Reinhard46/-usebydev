import test from "node:test";
import assert from "node:assert/strict";
import { duration, elapsed } from "../app/build/build-time.ts";

test("the clock follows real time across delayed renders and tab changes", () => {
  const run = { startedAt: 200.5 };
  assert.equal(elapsed(run, 199), 0);
  assert.equal(duration(elapsed(run, 1200.5)), "00:01");
  assert.equal(duration(elapsed(run, 62799)), "01:02");
  assert.equal(duration(elapsed(run, 3600200.5)), "1:00:00");
});

test("stopping freezes elapsed time, including zero, and retry starts a new clock", () => {
  const stop = { startedAt: 50, elapsedMs: 12980 };
  assert.equal(elapsed(stop, 63000), 12980);
  assert.equal(elapsed({ ...stop, elapsedMs: 0 }, 32000), 0);
  assert.equal(elapsed({ startedAt: 63000 }, 63000), 0);
});
