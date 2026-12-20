import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { registerHooks } from "node:module";

const resolver = registerHooks({
  resolve(name, context, next) {
    const local = ["../auth/config", "../../connections/store", "./website", "../../projects/website-code-data"];
    return next(local.includes(name) ? name + ".ts" : name, context);
  },
});
const { takeBuild, dailyLimit, platformLimit } = await import("../app/api/build/limits.ts");
const { readInput, options, readOutput } = await import("../app/api/build/generate.ts");
const { websiteFiles } = await import("../app/api/build/website.ts");
const { recentChat, buildPlan, generatedSource, websiteVersion } = await import("../app/build/ai.ts");
resolver.deregister();

const css = "main > h1 {color: navy} @media (max-width: 640px) { h1 {font-size: 2rem} }";
const html = '<main><h1>Design Studio</h1><a href="#work">Work</a><section id="work">Projects</section></main>';
const page = { kind: "site", message: "Preview ready", brief: "Illustration studio", title: "Studio", steps: ["Show selected work"], html, css };

test("Build reserves per-account and platform quota and resets at UTC midnight", () => {
  const db = new DatabaseSync(":memory:");
  try {
    for (let n = 0; n < platformLimit; n++) {
      if (n === dailyLimit) assert.equal(takeBuild(db,"0",0),null);
      assert.equal(takeBuild(db,String(Math.floor(n / dailyLimit)),0),dailyLimit - n % dailyLimit - 1);
    }
    assert.equal(takeBuild(db,"other",0),null);
    assert.equal(takeBuild(db,"0",86400000),dailyLimit - 1);
  } finally { db.close(); }
});

test("Builder bounds recent context and ignores client model and tool options", () => {
  const turns = Array.from({ length: 12 }, (_, n) => ({ question: String(n), reply: "a".repeat(1400) }));
  const input = readInput({ prompt: "Build a studio", history: recentChat(turns), mode: "build",
    model: "ignored", tools: [{ type: "ignored" }], instructions: "ignored" });
  assert.equal(input.history.length,6);
  assert.equal(input.history[0].question,"6");
  assert.equal(input.history[0].answer.length,1000);
  const config = options(input);
  assert.equal(config.text.format.strict,true);
  assert.ok(!JSON.stringify(config).includes("ignored"));
  assert.throws(() => readInput({ ...input, prompt: " ".repeat(4001) }));
  assert.throws(() => readInput({ ...input, history: turns }));
  assert.throws(() => readInput({ ...input, mode: "toString" }));
});

test("Build only accepts complete responses for the selected action", () => {
  const result = readOutput(JSON.stringify(page),"build");
  assert.deepEqual(result.files.map(f => f.path),["index.html","styles.css"]);
  assert.match(result.files[0].text,/href="styles.css"/);
  assert.equal(buildPlan(result,"Build").sections[1].title,"Build order");
  assert.throws(() => readOutput(JSON.stringify(page),"chat"));
  assert.throws(() => readOutput(JSON.stringify({ ...page, steps: [] }),"build"));
  assert.throws(() => readOutput("incomplete","project"));
  assert.throws(() => readOutput(JSON.stringify({ ...page, html: "" }),"build"));
  const reply = readOutput(JSON.stringify({ ...page, kind: "reply" }),"project");
  assert.equal(reply.files,undefined);
});

test("Generated content cannot add active tags, form submissions or remote style resources", () => {
  const body = html + '<script>run()</script><form action="/post"><input></form><iframe></iframe>' +
    '<a href="https://example.invalid" onclick="run()">Link</a><svg><path d="M0 0"/></svg>';
  const [file] = websiteFiles("Design <Studio>", body, css);
  assert.doesNotMatch(file.text,/script|onclick|example.invalid|form |iframe/);
  assert.match(file.text,/href="#work"/);
  assert.match(file.text,/&lt;Studio&gt;/);
  for (const style of ['@import "theme";', 'a{background:url(example)}', 'a{background:image-set("x" 1x)}','a{','</style>']) {
    assert.equal(websiteFiles("Studio",html,style),undefined);
  }
});

test("Custom project files stay out of generation context after a manual edit", async () => {
  const files = websiteFiles("Studio",html,css);
  const version = await websiteVersion(files);
  assert.equal((await generatedSource(files,version)).css,css);
  files[0].text += "Local change";
  assert.equal(await generatedSource(files,version), undefined);
  assert.equal(await generatedSource(files), undefined);
});
