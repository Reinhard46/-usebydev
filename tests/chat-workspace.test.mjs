import test from "node:test";
import assert from "node:assert/strict";
import { matchesText, readInterrupted, readMode } from "../app/build/chat-state.ts";

test("composer restores valid modes and keeps recovery text only", () => {
  for (const mode of ["ask", "plan", "build"]) {
    assert.equal(readMode(mode), mode);
    const entry = { mode, prompt: "Finish header", photo: true };
    assert.deepEqual(readInterrupted(JSON.stringify({ ...entry, src: "image goes here" })), entry);
  }
  for (const input of [null, "", "!", "[]", "null", ...[
    { mode: "plan", prompt: "  " }, { mode: "other", prompt: "hello" },
    { mode: "ask", prompt: "a".repeat(4001) },
  ].map(item => JSON.stringify(item))]) assert.equal(readInterrupted(input), undefined);
});

test("search matches all words across a request and its answer", () => {
  const text = ["Change the footer", "Contact added"];
  assert(matchesText("   CONTACT  footer  ", text));
  assert(!matchesText("footer header", text));
  assert(matchesText("", text));
});
