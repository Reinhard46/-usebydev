import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { registerHooks } from "node:module";

const resolver = registerHooks({
  resolve(name, context, next) {
    const local = ["./site-actions", "../projects/website-code-data", "../auth/config", "../../connections/store", "./website", "./edits", "../../projects/website-code-data"];
    return next(local.includes(name) ? name + ".ts" : name, context);
  },
});
const { buildUsage, takeBuild, settleBuild, dailyLimit, platformLimit } = await import("../app/api/build/limits.ts");
const { readInput, options, readOutput } = await import("../app/api/build/generate.ts");
const { websiteFiles } = await import("../app/api/build/website.ts");
const { originalRequest, recentChat, buildPlan, generatedSource, websiteVersion } = await import("../app/build/ai.ts");
const { protectPhotos } = await import("../app/build/managed-images.ts");
const { tokenCounts, costMicros, recordBuild, buildMetrics } = await import("../app/api/build/metrics.ts");
const { applyEdits } = await import("../app/api/build/edits.ts");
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

const drawing = (label, color) =>
  '<svg class="art" viewBox="0 0 120 80" aria-label="' + label + '"><circle cx="64" cy="40" r="32" fill="' + color + '"></circle></svg>';
const hero = drawing("Speaker", "#111");
const products = ["Headphones", "Lamp", "Bag", "Camera"].map(name => drawing(name, "#111")).join("");
const store = websiteFiles("Store", '<main><h1>Everyday goods</h1>' + hero + '<section>' + products + '</section></main>', css);
const previous = { html: store[0].text, css: store[1].text };
const change = edits => readOutput(JSON.stringify({ ...page, title: "Store", html: "", css: "", edits }), "project", previous);
const photo = { target: "svg1", find: "", replacement: drawing("Speaker", "#2c6958") };

test("a project photo request asks for edits, with each illustration addressable once", () => {
  const input = readInput({ prompt: "can oyu fix the photo please", mode: "project", previous, history: [] });
  const config = options(input);
  const props = config.text.format.schema.properties;
  assert.deepEqual(props.edits.items.properties.target.enum, ["html", "css", "svg1", "svg2", "svg3", "svg4", "svg5"]);
  assert.equal(props.html, undefined);
  assert.equal(props.css, undefined);
  assert.ok(JSON.parse(config.input).previous.html.includes("<!--svg1-->" + hero));
  assert.ok(options({ ...input, mode: "build" }).text.format.schema.properties.html);
  assert.ok(options({ ...input, previous: undefined }).text.format.schema.properties.html);
});

test("changing only the speaker preserves every product, the CSS and the next editable version", async () => {
  const { files } = change([photo]);
  assert.equal(files[0].text, previous.html.replace(hero, photo.replacement));
  assert.equal(files[1].text, previous.css);
  const next = await generatedSource(files, await websiteVersion(files));
  assert.deepEqual(next, { html: files[0].text, css: previous.css });
  assert.equal(change([{ target: "svg4", find: "#111", replacement: "#abc" }]).files[0].text,
    previous.html.replace(drawing("Bag", "#111"), drawing("Bag", "#abc")));
});

test("a follow-up can apply several precise edits together or answer without modifying the preview", () => {
  const { files } = change([
    { target: "html", find: "Everyday goods", replacement: "Goods for home" },
    { target: "css", find: "", replacement: ".art{max-width:100%}" },
    photo,
  ]);
  assert.ok(files[0].text.includes("Goods for home") && files[0].text.includes(products));
  assert.equal(files[1].text, previous.css + ".art{max-width:100%}");
  for (const kind of ["reply", "plan"]) {
    assert.equal(readOutput(JSON.stringify({ ...page, kind, edits: [] }), "project", previous).files, undefined);
  }
});

test("missing, ambiguous, overlapping, empty and unsafe edits cannot overwrite the original", () => {
  for (const edits of [
    [], [null], [photo, photo], [{ ...photo, target: "svg9" }],
    [{ ...photo, target: "html", find: "#111" }],
    [{ ...photo, find: "missing" }], [{ ...photo, replacement: hero }],
    [{ ...photo, replacement: "<svg></svg>" }], [{ ...photo, find: "</svg>", replacement: "" }],
    [{ ...photo, replacement: "<img>" }], [{ ...photo, replacement: "<svg><script>1</script></svg>" }],
    [{ ...photo, replacement: '<svg onload="foo()"></svg>' }],
    [{ target: "css", find: "", replacement: "body{background:url(https://example.invalid)}" }],
    [photo, {target: "html", find: "Speaker", replacement: "Other"}],
    [photo, {target: "css", find: "does-not-exist", replacement: "red"}],
  ]) assert.throws(() => change(edits));
  assert.ok(previous.html.includes(hero) && previous.html.includes(products));
});

test("Ask and Plan cannot return a site or modify files",()=>{
  for(const [mode,kind] of [["ask","reply"],["plan","plan"]]){
    const input=readInput({prompt:"Review this",history:[],mode});
    assert.deepEqual(options(input).text.format.schema.properties.kind.enum,[kind]);
    assert.throws(()=>readOutput(JSON.stringify(page),mode));
    const reply=readOutput(JSON.stringify({...page,kind}),mode);
    assert.equal(reply.files,undefined);
  }
});

test("usage mirrors actual accepted requests and UTC reset without sharing another user's totals", () => {
  const db = new DatabaseSync(":memory:");
  try {
    const day = 86_400_000;
    assert.deepEqual(buildUsage(db, "first", 123), {
      limit: dailyLimit, used: 0, remaining: dailyLimit, platformFull: false, resetsAt: day,
    });
    takeBuild(db, "first", 500);
    assert.equal(buildUsage(db, "first", day - 1).remaining, dailyLimit - 1);
    assert.equal(buildUsage(db, "second", day - 1).used, 0);
    for (let i = 1; i < platformLimit; i++) takeBuild(db, String(i), day - 1);
    assert.equal(buildUsage(db, "second", day - 1).platformFull, true);
    assert.equal(takeBuild(db, "second", day - 1), null);
    assert.equal(buildUsage(db, "second", day - 1).used, 0);
    assert.equal(buildUsage(db, "first", day).remaining, dailyLimit);
    assert.equal(buildUsage(db, "first", day).platformFull, false);
  } finally { db.close(); }
});

test("repair only clear section targets and unwrap language fences", () => {
  const content = '<main><h1>Store</h1><a href="#News">News</a><h2>News</h2>' +
    '<a href="#contact">Contact</a><section id="Contact">Visit us</section>' +
    '<a href="#Offers">Offers</a><h2>Offers</h2><h2>Offers</h2></main>';
  const files = websiteFiles("Store", content, css);
  assert.ok(files[0].text.includes('<h2 id="News">News</h2>'));
  assert.ok(files[0].text.includes('href="#Contact"'));
  assert.ok(!files[0].text.includes('id="Offers"'));
  const fenced = { ...page, html: "```html\n" + html + "\n```", css: "```css\n" + css + "\n```" };
  assert.deepEqual(readOutput(JSON.stringify(fenced), "build").files, readOutput(JSON.stringify(page), "build").files);
});

test("an undone change stays out of the model's next edit context", () => {
  const previous = { question: "Background", reply: "Green" };
  assert.deepEqual(recentChat([previous, { question: "Change", reply: "Orange", undone: true }]),
    [{ question: "Background", answer: "Green" }]);
});

test("a longer conversation keeps the initial brief and ignores undone work", () => {
  const turns = Array.from({ length: 8 }, (_, i) => ({ question: String(i), reply: "Done", undone: i === 0 }));
  assert.equal(originalRequest(turns), "1");
  assert.equal(originalRequest(turns.slice(0,7)), undefined);
  assert.deepEqual(recentChat(turns).map(entry => entry.question), ["2","3","4","5","6","7"]);
  turns[1].question = "a".repeat(1500);
  assert.equal(originalRequest(turns).length, 1000);
});

test("local visual changes survive an AI edit without exposing inline styles", () => {
  const source = '<main><h1 style="color:red" data-usebydev-original-style="{}">Hello</h1></main>';
  const protectedVersion = protectPhotos({html: source, css});
  assert.ok(protectedVersion);
  const masked = protectedVersion.previous.html;
  assert.ok(masked.includes("data-ub-local") && !masked.includes("color:red"));
  const edit = next => protectedVersion.restore(websiteFiles("Shop", next, css, true));
  const restored = edit(masked.replace("Hello", "Updated"));
  assert.ok(restored && restored[0].text.includes(source.replace("Hello","Updated")));
  assert.equal(edit("<main><h1>Updated</h1></main>"), undefined);
  assert.equal(edit(masked.replaceAll("h1","h2")), undefined);
  assert.equal(edit(masked + masked), undefined);
});

test("AI totals count errors, separate cached tokens and only report measurable costs", () => {
  const counts = tokenCounts({input_tokens: 100, output_tokens: 10, input_tokens_details: {cached_tokens: 60}});
  assert.deepEqual(counts, {input:100, cached:60, output:10});
  assert.equal(tokenCounts({input_tokens: 2,output_tokens:1,input_tokens_details:{cached_tokens:3}}), undefined);
  const rates = JSON.stringify({sample:{input:2,cached:1,output:5}});
  assert.equal(costMicros("sample",counts,rates),190);
  assert.equal(costMicros("unknown",counts,rates), undefined);
  assert.equal(costMicros("sample",counts,"{}"), undefined);
  const db = new DatabaseSync(":memory:");
  assert.equal(buildMetrics(db,0), undefined);
  recordBuild(db,0,200,"sample",counts);
  recordBuild(db,1,502,"sample");
  assert.deepEqual(buildMetrics(db,100), {finished:2,errors:1,measured:1,tokens:110,estimate:null});
  assert.equal(buildMetrics(db,86400000), undefined);
  db.close();
});

test("repair code fences around individual edits without charging for a second request", () => {
  const source = {html:"<main><h1>Goods</h1></main>",css:"h1 {color:red}"};
  const fixed = applyEdits(source,[
    {target:"html",find:"<h1>Goods</h1>",replacement:"```html\n<h1>Catalogue</h1>\n```"},
    {target:"css",find:source.css,replacement:"```css\nh1 {color:blue}\n```"},
  ]);
  assert.equal(fixed.html,"<main><h1>Catalogue</h1></main>");
  assert.equal(fixed.css,"h1 {color:blue}");
  assert.throws(()=>applyEdits(source,[{target:"html",find:"missing",replacement:"<h2>New</h2>"}]));
  assert.equal(websiteFiles("Store",source.html.replace("<h1>",'<h1 data-ub-local="0">'),source.css)[0].text.includes("data-ub-local"),false);
});

 test("a saved photo stays on the device and round trips through a targeted edit",()=>{
  const photo='<img alt="Cover" src="data:image/jpeg;base64,AAAA">';
  const original = '<main><h1 style="color:red">Hello</h1>'+photo+'</main>';
  const guarded = protectPhotos({html:original,css});
  assert.ok(guarded);
  assert.ok(!guarded.previous.html.includes('base64'));
  assert.ok(!guarded.previous.html.includes('data:image'));
  const restored=guarded.restore(websiteFiles("New",guarded.previous.html.replace('Hello','Shop'),css,true));
  assert.ok(restored[0].text.includes(photo));
  assert.ok(restored[0].text.includes('style="color:red"'));
  const lost=guarded.restore(websiteFiles("New",'<main><h1>Other</h1></main>',css,true));
  assert.equal(lost,undefined);
 });

test("failed, cancelled and abandoned generations release only that user's place", () => {
  const db = new DatabaseSync(":memory:");
  try {
    assert.equal(takeBuild(db, "a", 1000, "first"), dailyLimit - 1);
    assert.equal(takeBuild(db, "a", 1000, "second"), dailyLimit - 2);
    takeBuild(db, "b", 1000, "third");
    settleBuild(db, "second", true, 1200);
    settleBuild(db, "first", false, 1201);
    settleBuild(db, "first", true, 1202);
    settleBuild(db, "second", false, 1203);
    assert.equal(buildUsage(db, "a", 1204).used, 1);
    assert.equal(buildUsage(db, "b", 1204).used, 1);
    assert.equal(buildUsage(db, "b", 181001).used, 0);
    settleBuild(db, "third", true, 181002);
    assert.equal(buildUsage(db, "b", 181003).used, 0);
    assert.equal(buildUsage(db, "a", 181003).used, 1);
    assert.equal(takeBuild(db, "a", 86400000, "next"), dailyLimit - 1);
    assert.equal(buildUsage(db, "a", 86400000).used, 1);
  } finally { db.close(); }
});

test("retries still consume the shared daily budget", () => {
  const db = new DatabaseSync(":memory:");
  try {
    for (let i=0; i<platformLimit; i++) {
      assert.equal(takeBuild(db, "a", 10, String(i)), dailyLimit - 1);
      settleBuild(db, String(i), false, 20);
    }
    assert.equal(buildUsage(db, "a", 21).remaining, dailyLimit);
    assert.equal(takeBuild(db, "b", 21), null);
  } finally { db.close(); }
});

test("send just the selected JPEG as a separate visual input without embedding it in text", () => {
  const base = { mode:"build", prompt:"Design a salon", history:[] };
  const prefix = "data:image/jpeg;base64,";
  const reference = prefix + Buffer.from([255,216,255,...new Uint8Array(42),255,217]).toString("base64");
  const request = options(readInput({ ...base, reference }));
  assert.equal(request.input.length, 1);
  const [text, image] = request.input[0].content;
  assert.equal(text.type, "input_text");
  assert.equal(text.text.includes(reference), false);
  assert.equal(image.type, "input_image");
  assert.equal(image.image_url, reference);
  assert.equal(typeof options(readInput(base)).input, "string");
  for (const invalid of ["https://example.test/file", "data:image/svg+xml,<svg/>", prefix+"x", reference+"=", prefix+"a".repeat(700000)]) {
    assert.throws(() => readInput({...base, reference:invalid}));
  }
});

test("managed store controls survive a second edit while untrusted scripts and attributes are discarded", () => {
  const add = '<button data-ub-action="add" data-ub-product="Speaker" data-ub-price="2400" data-ub-currency="GBP" data-ub-stock="2" data-ub-shipping="300">Add</button>';
  const cart = '<button data-ub-action="cart">Bag</button>';
  const source = html + add.replace("<button", '<button onclick="unexpected()"') + cart + '<script>unexpected()</script>';
  const files = websiteFiles("Shop", source, css);
  assert.doesNotMatch(files[0].text,/unexpected/);
  assert.match(files[0].text,/data-usebydev-actions/);
  const masked = protectPhotos({html:files[0].text, css});
  assert.doesNotMatch(masked.previous.html, /<script/);
  const result = readOutput(JSON.stringify({...page, edits:[{target:"html",find:"Design Studio",replacement:"Shop"}]}), "project", masked.previous);
  const updated = masked.restore(result.files)[0].text;
  assert.equal(updated.match(/<script/g)?.length, 1);
  assert.ok(updated.includes(cart) && updated.includes(add));
  for (const invalid of [add.replace("2400","-1"), add.replace("GBP","unknown"), add.replace('"2"','"1.5"'), cart.replace("cart","other")]) {
    assert.doesNotMatch(websiteFiles("Shop",html+invalid,css)[0].text,/<script|<button/);
  }
  const long = websiteFiles("Shop",html+cart+"x".repeat(25400),css);
  assert.ok(long);
  assert.ok(protectPhotos({html:long[0].text,css}).previous.html.length < 32000);
});

test("an enquiry button may use a requested address, never an invented one", () => {
  const body = html + '<button data-ub-action="contact" data-ub-email="studio@example.test">Ask us</button>';
  const input = {mode:"build", prompt:"Contact studio@example.test.", history:[]};
  const payload = JSON.stringify({...page,html:body});
  const files = readOutput(payload,"build",undefined,input).files;
  assert.match(files[0].text,/data-ub-action="contact"/);
  assert.throws(() => readOutput(payload,"build",undefined,{...input,prompt:"Contact us", history:[{question:"Address?",answer:"studio@example.test"}]}));
  assert.throws(() => readOutput(payload.replace("studio@", "elsewhere@"),"build",undefined,input));
});

test("first builds include the entire approved plan and the last edit within independent limits", () => {
  const input = { mode: "build", history: [], prompt: "x".repeat(3996) + "edit",
    brief: "y".repeat(3996) + "plan", approvedSteps: ["Keep the menu", "Add a gallery"] };
  const body = JSON.parse(options(readInput(input)).input);
  assert.equal(body.prompt, input.prompt);
  assert.equal(body.brief, input.brief);
  assert.deepEqual(body.approvedSteps, input.approvedSteps);
  for (const approvedSteps of ["text", [null], Array(11).fill("x"), ["x".repeat(601)]]) {
    assert.throws(() => readInput({ ...input, approvedSteps }));
  }
  assert.throws(() => readInput({ ...input, mode: "ask" }));
});

test("approved steps reach targeted edits only with an existing preview, within the same plan limits", () => {
  const input = {
    mode: "project", prompt: "Update the gallery", history: [], approvedSteps: ["Add a selector", "Switch photos"],
    previous: { html: "<body><h1>Gallery</h1></body>", css: "" },
  };
  const request = options(readInput(input));
  assert.deepEqual(JSON.parse(request.input).approvedSteps, input.approvedSteps);
  assert.match(request.instructions, /Apply approvedSteps/);
  assert.throws(() => readInput({ ...input, previous: undefined }));
  for (const mode of ["ask", "plan", "chat"]) assert.throws(() => readInput({ ...input, mode }));
  for (const approvedSteps of [Array(11).fill("x"), ["x".repeat(601)]]) {
    assert.throws(() => readInput({ ...input, approvedSteps }));
  }
});
