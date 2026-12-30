import { signInFixture } from "./workspace-session.mjs";
// Run against a local production build with the same Chrome setup as build-mode.browser.mjs.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = Number(process.argv[2]);
assert.ok(Number.isInteger(port) && port > 0 && port < 65536);
const origin = "http://127.0.0.1:" + port;
const browser = await chromium.launch({channel:"chrome",headless:true});
const key = "usebydev.projects.v2.account." + "fixture";
const fixture = {
  id:"media-test", name:"Media test", prompt:"Studio", target:"web",
  websiteCode:[
    {path:"index.html", text:'<!doctype html><html><body><h1>Studio</h1><svg id="art" width="180" height="120" aria-label="Artwork"><rect width="180" height="120" fill="navy"/></svg></body></html>'},
    {path:"styles.css",text:"h1 { color: navy }"},
  ],
};

async function check(mobile) {
  const context = await browser.newContext({
    viewport:mobile ? {width:390,height:844} : {width:1390,height:910},
    hasTouch:mobile, isMobile:mobile,
  });
  await signInFixture(context, origin);
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/auth/get-session") return route.fulfill({ json: { user: { id: "fixture", emailVerified: true }, session: { userId: "fixture" } } });
    if (url.pathname.includes("/api/")) return route.fulfill({contentType:"application/json",body:"null"});
    return route.continue();
  });
  const page = await context.newPage();
  let errors = 0;
  page.on("pageerror",()=>{errors++});
  page.setDefaultTimeout(10000);
  await page.addInitScript(({key,fixture})=>{
    if (window === window.top && !localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify([fixture]));
  }, {key,fixture});
  const frame = page.frameLocator('iframe[title="Website preview"]');
  const panel = page.locator(".media-panel");
  const click = (name, scope=page)=>scope.getByRole("button",{name,exact:true}).click();
  const ready = ()=>page.locator(".media-save:enabled").waitFor();
  const saved = ()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key))[0].websiteCode[0].text,key);
  const initial = fixture.websiteCode[0].text;
  const label = panel.locator(".media-label input");
  await page.goto(origin+"/projects/"+fixture.id);
  await click("Select");
  await frame.locator("html[data-usebydev-selecting]").waitFor({state:"attached"});
  await frame.locator("#art").click();
  await click("Replace",frame);
  const upload = async buffer => {
    await panel.locator('input[type=file]').setInputFiles({name:"test.png",mimeType:"image/png",buffer});
  };
  await panel.locator(".media-drop:enabled").waitFor();
  await upload(Buffer.from("not an image"));
  await panel.locator(".media-status").getByText(/Couldn/).waitFor();
  const png = await page.evaluate(()=>{
    const c=document.createElement("canvas");
    const ctx=c.getContext("2d");
    ctx.fillStyle="teal";
    ctx.fillRect(10,10,100,100);
    return c.toDataURL().split(",")[1];
  });
  await upload(Buffer.from(png,"base64"));
  await ready();
  await click("1:1",panel);
  await label.fill("Edited");
  await ready();
  await frame.locator('img[alt="Edited"]').waitFor({state:"attached"});
  assert.equal(await saved(),initial);
  await click("Before",panel);
  await frame.locator("svg#art").waitFor({state:"attached"});
  await click("After",panel);
  await click("Mobile",panel);
  await panel.getByRole("checkbox",{name:"Separate crop"}).check();
  await click("4:5",panel);
  await ready();
  await frame.locator("picture source").waitFor({state:"attached"});

  await page.reload();
  if (mobile) await click("Workspace",page.locator(".project-pane-switch"));
  await click("Media");
  await click("Resume",panel);
  await ready();
  assert.equal(await label.inputValue(),"Edited");
  await click("Save changes",panel);
  await panel.waitFor({state:"hidden"});
  await frame.locator('picture img[alt="Edited"]').waitFor();
  assert.ok((await saved()).includes("picture"));
  await click("Undo visual edit");
  await frame.locator("svg#art").waitFor();
  assert.equal(await saved(),initial);
  await click("Redo visual edit");
  await frame.locator('picture img[alt="Edited"]').waitFor();
  assert.equal(errors,0);
  await context.close();
}

try {
  await check(false);
  await check(true);
} finally {
  await browser.close();
}
