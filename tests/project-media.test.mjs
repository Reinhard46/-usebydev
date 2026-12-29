import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import test from "node:test";

const resolver = registerHooks({
  resolve(name, context, next) {
    return next(/^(?:\.\/|\.\.\/projects\/)website-[a-z-]+$/.test(name) ? name+".ts" : name, context);
  },
});
const {applySelectionChange, pageMedia} = await import("../app/projects/website-selection-source.ts");
const {protectPhotos} = await import("../app/build/managed-images.ts");
resolver.deregister();

const page = [
  {path:"index.html", text:'<main><a href="#details"><svg viewBox="0 0 10 10" aria-label="Hero" class="product"><rect width="5" height="5"/></svg></a><p id="details">Details</p></main>'},
  {path:"styles.css", text:".product { width:100% }"},
];
const src = "data:image/webp;base64,AQID";
const mobileSrc = "data:image/png;base64,BAUG";
const change = {kind:"image",src,mobileSrc,fit:"cover",alt:'Blue "sky" & water'};
const video = {kind:"image",src:"data:video/webm;base64,BwgJ",alt:"Demo clip"};

test("the gallery maps illustrations and local files to their selectable paths",()=>{
  const [hero] = pageMedia(page);
  assert.equal(hero.path, "0.0.0");
  assert.equal(hero.name, "Hero");
  assert.match(hero.src, /^data:image\/svg\+xml/);
  const [local] = pageMedia([{path:"index.html", text:'<img src="./photo.png">'},{path:"photo.png",asset:mobileSrc}]);
  assert.equal(local.src, mobileSrc);
  assert.equal(local.name,"photo.png");
});

test("mobile art direction is reversible and preserves adjacent text, styles and links",()=>{
  const files = applySelectionChange(page,"0.0.0",change);
  assert.match(files[0].text, /<a href="#details"><picture/);
  assert.match(files[0].text, /class="product"/);
  assert.match(files[0].text, /max-width: 640px/);
  assert.ok(page[0].text.includes("<svg"));
  const [hero] = pageMedia(files);
  assert.equal(hero.mobileSrc,mobileSrc);
  assert.equal(hero.alt,change.alt);
  const clipped = applySelectionChange(files,hero.path,video);
  assert.ok(!clipped[0].text.includes("<picture"));
  assert.match(clipped[0].text, /<video[^>]+controls/);
  const restored = applySelectionChange(clipped,pageMedia(clipped)[0].path,{...change,mobileSrc:undefined});
  assert.match(restored[0].text, /<img .*<\/a><p id="details">Details/);
  assert.equal(restored[1],page[1]);
  assert.equal(pageMedia(restored).length,1);
});

test("an empty page accepts an insertion and rejects unsupported replacements",()=>{
  const added = applySelectionChange([{path:"index.html",text:"<main></main>"}],"",change);
  assert.equal(pageMedia(added)[0].src,src);
  assert.throws(()=>applySelectionChange(page,"0",change));
  assert.throws(()=>applySelectionChange(page,"0.0.0",{...change,src:"javascript:void(0)"}));
  assert.throws(()=>applySelectionChange(page,"0.0.0",{...change,mobileSrc:video.src}));
  assert.throws(()=>applySelectionChange(page,"0.0.0",{...change,src:src+"a".repeat(270000)}));
});

test("embedded crops and video stay out of AI context and survive a text edit",()=>{
  const files = applySelectionChange(applySelectionChange(page,"0.0.0",change),"",video);
  const masked=protectPhotos({html:files[0].text,css:files[1].text});
  assert.ok(masked);
  assert.doesNotMatch(masked.previous.html,/data:(?:video|image)/);
  const result=masked.restore([{path:"index.html",text:masked.previous.html.replace("Details","More")},files[1]]);
  assert.ok(result);
  const [hero,clip]=pageMedia(result);
  assert.equal(hero.mobileSrc,mobileSrc);
  assert.equal(clip.src,video.src);
  assert.equal(masked.restore([{path:"index.html",text:"<main></main>"},files[1]]),undefined);
});
