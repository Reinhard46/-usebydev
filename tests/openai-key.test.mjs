import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import { openAIKeyError } from "../app/connections/openai-key.ts";

test("OpenAI accepts pasted project and service keys, with no fixed key length", () => {
  for (const prefix of ["sk", "sk-proj", "sk-svcacct"]) {
    const value = [prefix, randomUUID(), randomUUID()].join("-");
    assert.equal(openAIKeyError("  " + value + "\n",randomUUID()), "");
  }
});

test("OpenAI blocks autofilled account details, including duplicate secrets, without echoing input", () => {
  const account = randomUUID();
  const key = ["sk",randomUUID()].join("-");
  for (const value of ["", account, account + "@example.invalid", key + " " + account, " " + key + " ", key + "x".repeat(1024)]) {
    const issue = openAIKeyError(value,key);
    assert.ok(issue && !issue.includes(account) && !issue.includes(key));
  }
});
