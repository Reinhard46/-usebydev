import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// Match Next's extensionless TypeScript imports for the frame builder.
const resolver = registerHooks({
  resolve(name, context, next) {
    return next(/^\.\/website-[a-z-]+$/.test(name) ? name + ".ts" : name, context);
  },
});
const { websiteFrameDocument } = await import("../app/projects/website-frame-document.ts");
resolver.deregister();

function preview(html, thumbnail = true) {
  return websiteFrameDocument([
    { path: "index.html", text: html },
    { path: "styles.css", text: "body { color: navy }" },
  ], new Map(), { selectable: false, thumbnail });
}

test("project cards render saved markup and local styles without running the website", () => {
  const page = preview(`<meta http-equiv="refresh" content="0">
    <link rel="stylesheet" href="styles.css">
    <link rel="preconnect" href="https://example.invalid">
    <h1 onclick="alert(1)">Weekend market</h1>
    <input autofocus><script>document.title = "Run"</script><iframe src="other.html"></iframe>`);
  assert.match(page, /<h1>Weekend market<\/h1>/);
  assert.match(page, /data:text\/css/);
  assert.match(page, /default-src 'none'/);
  assert.match(page, /img-src data:;/);
  assert.doesNotMatch(page, /<script|script-src|<iframe|onclick|autofocus|preconnect|http-equiv="refresh"/);
});

test("empty and script-only sites use the project cover", () => {
  assert.equal(preview(""), "");
  assert.equal(preview("<style>body { margin:0 }</style><main></main><script>start()</script>"), "");
  assert.match(preview("<svg><rect width='2' height='2'></rect></svg>"), /<svg>/);
});

test("opening the full project still includes its interactive navigation", () => {
  const page = preview("<h1>Market</h1><script>start()</script>", false);
  assert.match(page, /usebydev-preview-navigation/);
  assert.match(page, /<script>start\(\)<\/script>/);
});

test("layout checks use the project styles without running another copy of the app", () => {
  const page = websiteFrameDocument([
    { path: "index.html", text: `<link rel="stylesheet" href="styles.css">
      <img loading="lazy" src="photo.png" onerror="start()"><input autofocus>
      <script>start()</script><iframe src="other.html"></iframe>` },
    { path: "styles.css", text: "@media(max-width:440px){body{width:600px}}" },
  ], new Map(), { selectable: true, probe: true });
  assert.match(page, /data:text\/css/);
  assert.match(page, /usebydev-request-report/);
  assert.doesNotMatch(page, /usebydev-preview-navigation|start\(\)|loading="lazy"|<iframe|onerror|autofocus/);
});

test("preview reports contain only nonnegative integer counts", async () => {
  const { readReport } = await import("../app/projects/preview-layout.ts");
  const counts = { images: 1, pending: 0, links: 2, buttons: 0, overflow: 50 };
  const report = { type: "usebydev-preview-report", ...counts };
  assert.deepEqual(readReport({ ...report, extra: "ignored" }), counts);
  for (const invalid of [null, {}, counts, { ...report, images: -1 }, { ...report, links: 1.1 },
    { ...report, overflow: Infinity }, { ...report, pending: "0" }, { ...report, buttons: NaN }])
    assert.equal(readReport(invalid), undefined);
});
