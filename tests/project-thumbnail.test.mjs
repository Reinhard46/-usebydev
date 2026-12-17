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
