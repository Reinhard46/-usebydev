// Run against an isolated local production build with Chrome and playwright-core.
// node tests/build-mode.browser.mjs <local port> [mobile]
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = Number(process.argv[2]);
const mobile = process.argv[3] === "mobile";
const origin = "http://127.0.0.1:" + port;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let browser, page, step = "setup";
try {
  assert(Number.isInteger(port) && port > 0 && port < 65536);
  browser = await chromium.launch({ channel: "chrome", headless: true });
  page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1536, height: 960 },
    serviceWorkers: "block", hasTouch: mobile, isMobile: mobile,
  });
  page.setDefaultTimeout(6500);
  const errors = [];
  page.on("pageerror", () => errors.push(true));
  const requests = [], payloads = [];
  let fail = false, delay = 350, remaining = 20, failUsage = false, usageDelay = 0;
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/auth/get-session") return route.fulfill({ json: {
      user: { id: "sample-owner", emailVerified: true, name: "Sam", email: "sam@example.test" },
      session: { userId: "sample-owner" }
    }});
    if (url.pathname === "/api/auth/workspace-profile") return route.fulfill({ json: {
      userId: "sample-owner", revision: 1, details: { firstName: "Sam", lastName: "", username: "sam" }
    }});
    if (url.pathname === "/api/build") {
      if (route.request().method() === "GET") {
        const count = remaining;
        await pause(usageDelay);
        return route.fulfill({ status: failUsage ? 503 : 200, json: {
          limit: 20, remaining: count, used: 20 - count, resetsAt: Date.now() + 3600000, platformFull: false
        }}).catch(() => {});
      }
      const { mode } = route.request().postDataJSON();
      requests.push(mode);
      payloads.push(route.request().postDataJSON());
      const shouldFail = fail;
      await pause(delay);
      if (shouldFail) return route.fulfill({ status: 503, json: { error: "Please retry this request." } }).catch(() => {});
      const json = {
        kind: mode === "ask" ? "reply" : mode === "plan" ? "plan" : "site",
        message: mode === "ask" ? "Use a simple menu." : "A simple store with a menu.",
        brief: "A simple store", title: "Test shop", steps: ["Add a menu"], remaining: --remaining,
        files: mode === "build" ? [{path:"index.html",text:"<!doctype html><html><body><h1>Test shop</h1></body></html>"}] : undefined,
      };
      return route.fulfill({ json }).catch(() => {});
    }
    if (url.pathname.startsWith("/api/")) return route.fulfill({ json: {} });
    if (route.request().method() !== "GET") return route.abort();
    return route.continue();
  });
  step = "page";
  await page.goto(origin + "/build", {waitUntil: "domcontentloaded"});
  const composer = page.locator(".build-composer");
  const field = composer.locator("#brief");
  const picker = composer.getByRole("combobox", { name: "Chat mode" });
  const options = composer.getByRole("listbox", { name: "Chat mode" });
  const send = composer.locator("button[type=submit].ub-build");
  const profile = page.getByRole("button", {name:"Profile", exact:true});
  const select = async label => {
    await picker.click();
    await options.getByRole("option", { name: label, exact: true }).click();
    await options.waitFor({state:"hidden"});
    assert.equal((await picker.innerText()).trim(), label);
  };
  await picker.waitFor();
  await page.evaluate(() => document.fonts.ready);
  await pause(250);
  step = "new project";
  assert.equal((await picker.innerText()).trim(), "Build");
  assert.equal(await composer.locator(".intent-bar, .build-balance").count(), 0);
  assert(await send.isDisabled());
  assert(await send.locator("svg").isVisible());
  const initial = await send.boundingBox();
  const idea = "Build a shop for local artists.";
  await field.fill(idea);
  assert(await send.isEnabled());
  assert.deepEqual(await send.boundingBox(), initial);

  step = "mode menu";
  const checkPlacement = async () => {
    await picker.click();
    const anchor = await picker.boundingBox();
    const menu = await options.boundingBox();
    const box = await composer.boundingBox();
    assert(menu.y + menu.height <= anchor.y && menu.y > 0);
    assert(menu.x >= box.x && menu.x + menu.width <= box.x + box.width);
    assert.equal(await options.getByRole("option").count(), 3);
    await page.keyboard.press("Escape");
    assert(await picker.evaluate(el => el === document.activeElement));
  };
  await checkPlacement();
  await picker.press("ArrowUp");
  await picker.press("Home");
  await picker.press("Enter");
  assert.equal((await picker.innerText()).trim(), "Ask");
  for (const label of ["Plan", "Ask", "Build", "Plan"]) await select(label);
  assert.equal(await field.inputValue(), idea);
  assert.deepEqual(await send.boundingBox(), initial);
  assert.equal(requests.length, 0);

  step = "narrow screens";
  if (mobile) {
    for (const width of [430, 375, 360, 320, 390]) {
      await page.setViewportSize({width, height: 844});
      await checkPlacement();
      const [tools, actions] = await composer.locator(".composer-tools").evaluateAll(
        list => list.map(el => el.getBoundingClientRect())
      );
      if (width >= 360) assert(Math.abs(tools.top - actions.top) < 8);
      assert(await composer.evaluate(el => el.scrollWidth <= el.clientWidth));
      assert(await picker.locator(".app-select-value").evaluate(el => el.scrollWidth <= el.clientWidth));
    }
  }
  step = "reload";
  await page.reload({waitUntil: "domcontentloaded"});
  await picker.waitFor();
  assert.equal((await picker.innerText()).trim(), "Plan");
  assert.equal(await field.inputValue(), idea);
  await select("Ask");

  step = "profile usage";
  await profile.click();
  const usage = page.locator(".profile-usage");
  await usage.getByText("20/20").waitFor();
  await usage.click();
  const dialog = page.locator(".build-allowance");
  await dialog.waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({state: "hidden"});
  assert(await usage.isVisible());
  const refresh = () => page.evaluate(() => window.dispatchEvent(new Event("build-usage-change")));
  step = "delayed usage";
  remaining = 5;
  usageDelay = 500;
  const started = page.waitForRequest(req => req.url() === origin + "/api/build" && req.method() === "GET");
  await refresh();
  await started;
  await pause(75);
  remaining = 2;
  usageDelay = 0;
  await refresh();
  await usage.getByText("2/20").waitFor();
  await pause(550);
  assert.equal(await usage.getAttribute("data-low"), "true");
  step = "usage retry";
  failUsage = true;
  await refresh();
  await usage.getByText("Retry").waitFor();
  remaining = 20;
  failUsage = false;
  await usage.click();
  await dialog.getByText(/20 of 20/).waitFor();
  await dialog.getByRole("button", {name:"Close"}).click();
  await page.keyboard.press("Escape");
  await usage.waitFor({state:"hidden"});
  assert.equal(await field.inputValue(), idea);

  step = "zero allowance";
  remaining = 0;
  await refresh();
  const checkAgain = composer.getByRole("button", { name: "Check again" });
  await checkAgain.waitFor();
  assert(await send.isDisabled());
  assert.equal(await field.inputValue(), idea);
  assert.equal(requests.length, 0);
  remaining = 20;
  await checkAgain.click();
  await checkAgain.waitFor({state:"hidden"});

  step = "ask failure";
  fail = true;
  await send.click();
  await composer.getByText("Please retry this request.").waitFor();
  assert.equal(await field.inputValue(), idea);
  assert(await picker.isEnabled());
  step = "ask retry";
  fail = false;
  delay = 750;
  await send.click();
  const stop = composer.getByRole("button", {name:"Stop generating"});
  await stop.waitFor();
  assert(await picker.isDisabled());
  await field.fill("Plan the store layout.");
  await composer.getByText("Use a simple menu.").waitFor();
  assert.equal(await field.inputValue(), "Plan the store layout.");
  step = "plan";
  await select("Plan");
  await send.click();
  await composer.getByRole("button", {name:"Build with this"}).waitFor();
  step = "stop";
  delay = 1100;
  await field.fill("Include a special offers section.");
  await send.click();
  await stop.click();
  await pause(1200);
  assert(await picker.isEnabled());
  assert.equal(await field.inputValue(), "Include a special offers section.");
  await composer.locator(".brief-close").click();
  assert.equal((await picker.innerText()).trim(), "Build");
  assert.equal(await field.inputValue(), "");
  step = "build";
  await field.fill(idea);
  await send.click();
  await page.waitForURL(/\/projects\//);
  step = "project preview";
  await page.frameLocator('iframe[title="Website preview"][data-inactive="false"]').getByText("Test shop").waitFor();
  if (mobile) await page.getByRole("button", {name: "Workspace", exact: true}).click();
  step = "project editor";
  const editor = page.locator(".project-editor-composer .intent-bar");
  await editor.waitFor();
  await editor.locator(".build-balance").waitFor();
  assert.deepEqual(requests, ["ask", "ask", "plan", "plan", "build"]);
  step = "fresh brief and starter prompts";
  const openBuild = async () => {
    await page.goto(origin + "/build", {waitUntil:"domcontentloaded"});
    await picker.waitFor();
    assert.equal(await field.inputValue(), "");
    assert.equal(await composer.locator(".brief-plan").count(), 0);
  };
  await openBuild();
  const starters = page.locator(".ub-starters button");
  assert.equal(await starters.count(), 8);
  await starters.first().click();
  const example = await field.inputValue();
  await starters.first().click();
  assert.equal(await field.inputValue(), example);
  await starters.nth(1).click();
  await page.getByRole("button", {name:"Add to brief"}).click();
  assert((await field.inputValue()).startsWith(example + "\n\n"));
  await field.fill("a".repeat(4001));
  assert(await send.isDisabled());
  assert.equal((await field.inputValue()).length, 4001);

  step = "plan detail and photo selection";
  await field.fill(idea);
  await composer.locator(".plan-menu summary").click();
  await composer.locator(".plan-menu .composer-menu-option").first().click();
  assert.equal((await picker.innerText()).trim(), "Plan");
  const image = await page.evaluate(() => document.createElement("canvas").toDataURL().split(",")[1]);
  const attach = async () => {
    await composer.locator('input[accept="image/*"]').setInputFiles({
      name: "sample.png", mimeType: "image/png", buffer: Buffer.from(image,"base64"),
    });
    await composer.locator(".ub-ref-options button").first().waitFor();
  };
  await attach();
  await page.reload({waitUntil:"domcontentloaded"});
  await composer.getByText("Continue without").waitFor();
  assert(await send.isDisabled());
  await attach();
  await composer.locator(".ub-ref-options button").first().click();
  await send.click();
  const buildPlan = composer.getByRole("button", {name:"Build with this"});
  await buildPlan.waitFor();
  assert.equal(payloads.at(-1).mode, "plan");
  assert(payloads.at(-1).reference);
  assert.deepEqual(payloads.at(-1).history, []);

  step = "resume an unfinished plan";
  const change = "Add a gallery of glazed cups.";
  await field.fill(change);
  await page.locator(".projects-heading").getByRole("button", {name:"New project"}).click();
  assert.equal(await field.inputValue(), "");
  assert.equal(await composer.locator(".brief-plan").count(), 0);
  await page.getByRole("button", {name:"Messages", exact:true}).click();
  await page.getByRole("button", {name:"Draft history"}).click();
  await page.getByRole("dialog").getByRole("button", {name: /local artists/}).first().click();
  await buildPlan.waitFor();
  assert.equal(await field.inputValue(), change);
  assert.equal(await composer.locator(".ub-ref-options [aria-pressed=true]").count(), 0);
  step = "build with plan and latest edit";
  if (mobile) {
    await select("Build");
    await send.click();
  } else await buildPlan.click();
  await page.waitForURL(/\/projects\//);
  await page.frameLocator('iframe[title="Website preview"][data-inactive="false"]').getByText("Test shop").waitFor();
  assert.equal(requests.length, 7);
  const built = payloads.at(-1);
  assert.equal(built.mode, "build");
  assert.equal(built.brief, "A simple store");
  assert.deepEqual(built.approvedSteps, ["Add a menu"]);
  assert.equal(built.prompt, change);
  assert.equal(built.reference, undefined);
  assert.equal(built.history[0].question, idea);
  await openBuild();
  assert.deepEqual(errors, []);
  console.log("pass");
} catch (error) {
  console.log("failed", step, Number(String(error.stack).match(/\.mjs:(\d+):/)?.[1] || 0));
  process.exitCode = 1;
} finally {
  await browser?.close();
}
