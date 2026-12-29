import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { parseWebsiteFiles, validWebsiteFolders } from "../app/projects/website-code-data.ts";
import { loadWebsiteAssets } from "../app/projects/website-frame-assets.ts";

const hook = registerHooks({
  resolve(name, context, next) {
    return next(name === "../website-code-data" ? name + ".ts" : name, context);
  },
});
const { addToPage, foldersOf, importFiles, parseFileSet, relocate, validateDestination } =
  await import("../app/projects/[id]/file-operations.ts");
hook.deregister();

const home = {path:"index.html",text:'<!doctype html><head></head><body><h1>Lake Studio</h1></body>'};
const code = {path:"app.js",text:"// example"};
const project = {files:[home,code],folders:["images","styles/pages"]};
const logo = {path:"images/logo.png",asset:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="};

test("folders include parents and preserve valid empty paths without placeholder files", () => {
  assert.deepEqual(foldersOf(project), ["images","styles","styles/pages"]);
  assert.deepEqual(parseFileSet(project),project);
  for (const path of ["../private","/etc","nested//extra","a/b/c/d/e","a/.git","a\\b"]) {
    assert.equal(validWebsiteFolders([path]),false);
    assert.ok(validateDestination(project,path,"folder"));
  }
  assert.ok(validateDestination(project,"styles","folder"));
  assert.ok(validateDestination(project,"Images/icon.png","image"));
  assert.ok(validateDestination(project,"APP.js","text"));
  assert.ok(validateDestination(project,"WEBSITE.JSON","text"));
  assert.ok(validateDestination(project,"index.html","text"));
  assert.equal(validateDestination(project,"styles/pages/detail.css","text"),undefined);
});

test("imports are all or nothing, including collisions, invalid UTF-8 and binary files", async () => {
  const file = new File(["body {}\r\n"],"page.css");
  const result = await importFiles(project,"styles",[file],false);
  assert.deepEqual(result.at(-1),{path:"styles/page.css",text:"body {}\n"});
  for (const bad of [new File([""],"APP.JS"),new File([""],"page.css"),new File(["oops"],"logo.png"),
    new File(["\0"],"bad.js"),new File([Uint8Array.from([0xff])],"bad.js"),new File([""],"../test.html"),
    new File([""],"website.json"),new File(["x".repeat(384*1024)],"large.js")]) {
    await assert.rejects(importFiles(project,"",[file,bad],false));
  }
  const spaced = new File(["body {}"], "my style.css");
  assert.equal((await importFiles(project, "", [spaced], false)).at(-1).path, "my-style.css");
  await assert.rejects(importFiles(project, "", [spaced, new File([""], "my-style.css")], false));
  await assert.rejects(importFiles(project,"",[file],true));
  assert.deepEqual(project.files,[home,code]);
});

test("only bundled or bounded, type-matched image assets reach preview and export", async () => {
  const valid = parseWebsiteFiles([home,logo]);
  assert.deepEqual(valid,[home,logo]);
  const assets = await loadWebsiteAssets(valid,new AbortController().signal);
  assert.equal(assets.get(logo.path),logo.asset);
  assert.ok(parseWebsiteFiles([home,{path:"moved.webp",asset:"/salon-preview.webp"}]));
  for (const asset of ["/other.webp","https://example.com/untrusted","data:image/svg+xml;base64,AAAA",
    logo.asset + "A",logo.asset.slice(0,-2) + "A".repeat(710000) + "=="]) {
    assert.equal(parseWebsiteFiles([home,{...logo,asset}]),undefined);
  }
  for (const path of ["not.png.js","logo.jpg","../logo.png"]) assert.equal(parseWebsiteFiles([home,{...logo,path}]),undefined);
});

test("link once and move relative sources while preserving external links, markup and scripts", () => {
  let files = [{...home,text:home.text.replace("<h1>",'<a href="https://outside.example/app.js">FAQ</a><h1>')},
    code, logo, {path:"styles.css",text:'a{background:url("images/logo.png?v=1#crop")}'}];
  for (const path of ["styles.css",code.path,logo.path]) {
    files = addToPage(files,path);
    assert.throws(()=>addToPage(files,path));
  }
  const copy = relocate(files,"styles.css","styles/theme.css",true);
  assert.equal(copy[0].text,files[0].text);
  assert.equal(copy.at(-1).text,'a{background:url("../images/logo.png?v=1#crop")}');
  files = relocate(files,"app.js","scripts/cart.js",false);
  files = relocate(files,"images/logo.png","media/new.png",false);
  files = relocate(files,"styles.css","css/site.css",false);
  assert.match(files[0].text,/href="css\/site.css"/);
  assert.match(files[0].text,/src="scripts\/cart.js"/);
  assert.match(files[0].text,/src="media\/new.png"/);
  assert.match(files[0].text,/https:\/\/outside.example\/app.js/);
  assert.equal(files[3].text,'a{background:url("../media/new.png?v=1#crop")}');
  assert.ok(parseWebsiteFiles(files));
});
