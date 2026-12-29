// Run against an isolated local production build with Chrome and playwright-core.
// node tests/build-mode.browser.mjs <local port> [mobile]
import assert from "node:assert/strict";
import { mockDictation, dictateAndSend } from "./build-dictation.browser.mjs";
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
        files: ["build", "project"].includes(mode) ? [
          {path: "index.html", text: "<!doctype html><html><body><h1>" + (mode === "build" ? "Test shop" : "Updated shop") +
            "</h1><svg aria-label='Hero image' width='180' height='100'><rect width='180' height='100' fill='green'/></svg></body></html>"},
          {path: "styles.css", text: mode === "build" ? "h1 {color:black}" : "h1 {color:blue}"},
        ] : undefined,
      };
      return route.fulfill({ json }).catch(() => {});
    }
    if (url.pathname.startsWith("/api/")) return route.fulfill({ json: {} });
    if (route.request().method() !== "GET") return route.abort();
    return route.continue();
  });
  await mockDictation(page);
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

  step = "ask after speech ends";
  await field.fill("");
  await composer.getByRole("button", {name:"Start dictation"}).click();
  await composer.locator('.mic-recorder[data-activity="listening"]').waitFor();
  await page.evaluate(text => {
    window.dictation.words(text);
    window.dictation.onend();
  }, idea);
  await composer.locator('.mic-recorder[data-activity="review"]').waitFor();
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
  step = "build dictation";
  await dictateAndSend(page, composer, field, send, requests, idea);
  await page.waitForURL(/\/projects\//);
  step = "project preview";
  await page.frameLocator('iframe[title="Website preview"][data-inactive="false"]').getByText("Test shop").waitFor();
  if (mobile) await page.getByRole("button", {name: "Workspace", exact: true}).click();
  step = "project editor";
  const editor = page.locator(".project-editor-composer");
  await editor.getByRole("combobox", {name: "Chat mode"}).waitFor();
  await editor.locator(".build-balance").waitFor();
  assert.deepEqual(requests, ["ask", "ask", "plan", "plan", "build"]);
  assert.equal(payloads.at(-1).prompt, idea);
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
  step = "editor tools";
  if (mobile) await page.getByRole("button", {name:"Workspace", exact:true}).click();
  const text = editor.locator("#project-message");
  const btn = name => editor.getByRole("button",{name,exact:true});
  const more = btn("More tools");
  const thread = page.locator(".demo-chat-thread");
  const mode = editor.getByRole("combobox");
  const choose = async label => {
    await mode.click();
    await editor.getByRole("option", {name:label, exact:true}).click();
    assert.equal((await mode.innerText()).trim(),label);
  };
  const submit = btn("Send project message");
  await text.waitFor();
  step = "editor task and platform menus";
  const tasks = editor.locator(".project-todo summary");
  const platforms = editor.locator(".project-composer-platforms summary");
  const checkMenu = async (trigger, panel) => {
    await trigger.click();
    await panel.waitFor();
    assert(await panel.evaluate(el => {
      const bounds = el.closest(".project-conversation").getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return box.top >= bounds.top && box.bottom <= bounds.bottom && box.left >= bounds.left && box.right <= bounds.right;
    }));
  };
  const originalSend = await submit.boundingBox();
  await checkMenu(tasks, editor.locator(".project-todo ul"));
  const task = editor.locator(".project-todo input").first();
  const countBefore = await tasks.innerText();
  await task.click();
  assert.notEqual(await tasks.innerText(), countBefore);
  await task.click();
  assert.equal(await tasks.innerText(), countBefore);
  await page.keyboard.press("Escape");
  assert(await tasks.evaluate(el => el === document.activeElement));
  const platformOptions = editor.locator(".project-composer-platforms fieldset");
  await checkMenu(platforms, platformOptions);
  assert(await platformOptions.locator("input:checked").count() > 0);
  const desktopTarget = platformOptions.getByLabel("Desktop", {exact:true});
  await desktopTarget.check();
  assert((await platforms.innerText()).includes("Desktop"));
  const primaryDesktop = platformOptions.getByRole("button", {name:"Make Desktop the primary platform"});
  await primaryDesktop.click();
  assert.equal(await primaryDesktop.getAttribute("aria-pressed"), "true");
  await desktopTarget.uncheck();
  assert.equal((await platforms.innerText()).trim(), "Web");
  await page.keyboard.press("Escape");
  assert(await platforms.evaluate(el => el === document.activeElement));
  assert.deepEqual(await submit.boundingBox(), originalSend);

  if (!mobile) {
    step = "wide editor shortcuts";
    const viewport = page.viewportSize();
    await page.setViewportSize({width:2300, height:1000});
    await text.fill("Keep my request.");
    const reviewToggle = btn("Review preview");
    await reviewToggle.click();
    await btn("Close preview review").waitFor();
    await page.keyboard.press("Escape");
    assert(await reviewToggle.evaluate(el => el === document.activeElement));
    await btn("View restore points").click();
    const save = page.getByRole("button", {name:"Save checkpoint now"});
    await save.waitFor();
    await page.keyboard.press("Escape");
    await save.waitFor({state:"hidden"});
    assert.equal(await text.inputValue(), "Keep my request.");
    await text.fill("");
    await page.setViewportSize(viewport);
  }

  step = "editor writing space";
  const emptyHeight = (await text.boundingBox()).height;
  const sendY = (await submit.boundingBox()).y;
  await text.fill("Update the gallery.\nKeep the header.\nAdd a link.");
  assert.equal((await text.boundingBox()).height, emptyHeight);
  assert(await text.evaluate(el => el.scrollHeight <= el.clientHeight + 1));
  await text.fill("Another line.\n".repeat(14));
  assert((await text.boundingBox()).height > emptyHeight);
  assert(await text.evaluate(el => el.scrollHeight > el.clientHeight));
  assert.equal((await submit.boundingBox()).y, sendY);
  const grownHeight = (await text.boundingBox()).height;
  await text.evaluate(el => el.setSelectionRange(3, 12));
  await btn("Expand message").click();
  assert((await text.boundingBox()).height > grownHeight);
  assert(await text.evaluate(el => el === document.activeElement && el.selectionStart === 3 && el.selectionEnd === 12));
  await page.keyboard.press("Escape");
  assert.equal((await text.boundingBox()).height, grownHeight);
  assert.equal((await submit.boundingBox()).y, sendY);
  await text.fill("");
  assert.equal((await text.boundingBox()).height, emptyHeight);

  if (mobile) {
    await page.setViewportSize({width:390, height:416});
    await text.fill("Update the photo.\n".repeat(10));
    const log = await thread.boundingBox();
    const send = await submit.boundingBox();
    assert(log.y + log.height <= (await text.boundingBox()).y);
    assert(send.y + send.height <= 416);
    await checkMenu(platforms, platformOptions);
    await text.click({position:{x:8, y:10}});
    assert(await platformOptions.isHidden());
    await text.fill("");
    await page.setViewportSize({width:390, height:844});
  }

  step = "editor header";
  const header = page.locator(".project-editor-header");
  const bar = page.locator(".project-workspace-toolbar");
  const actions = header.getByRole("button", {name:"Project actions"});
  const menu = page.locator(".editor-actions");
  const originalField = await text.boundingBox();
  await text.fill("Keep my request.");
  await actions.click();
  await menu.waitFor();
  assert.deepEqual(await text.boundingBox(), originalField);
  for (const name of ["Project info", "Team members", "Store setup", "Open website preview"]) {
    assert(await menu.getByRole("button", {name, exact:true}).isVisible());
  }
  for (const name of ["Code", "GitHub", "Share website"]) {
    assert(await (mobile ? menu : header).getByRole("button", {name, exact:true}).isVisible());
  }
  await page.keyboard.press("End");
  assert(await menu.getByRole("button", {name:"Store setup"}).evaluate(el => el === document.activeElement));
  await page.keyboard.press("Escape");
  assert(await actions.evaluate(el => el === document.activeElement));
  await actions.click();
  await text.click();
  assert(await menu.isHidden());
  if (mobile) await bar.getByRole("button", {name:"Workspace tools"}).click();
  const shortcuts = mobile ? menu : bar;
  await shortcuts.getByRole("button", {name:"Version history & backup", exact:true}).click();
  const checkpoint = page.getByRole("button", {name:"Save checkpoint now"});
  await checkpoint.waitFor();
  await page.keyboard.press("Escape");
  await checkpoint.waitFor({state:"hidden"});
  assert.equal(await text.inputValue(), "Keep my request.");
  assert.deepEqual(await text.boundingBox(), originalField);
  await text.fill("");

  step = "editor toolbar";
  if (mobile) {
    const tools = page.getByRole("button", { name: "Workspace tools", exact: true });
    assert.equal(await tools.getAttribute("aria-expanded"), "false");
    await tools.click();
    await page.getByRole("button", { name: "Version history & backup", exact: true }).waitFor();
    await tools.click();
    await page.getByRole("button", { name: "Activity", exact: true }).click();
    await page.getByRole("button", { name: "Chat", exact: true }).click();
    for (const width of [320, 360, 410, 480, 590, 390]) {
      await page.setViewportSize({width, height:844});
      const [left, right] = await editor.locator(".composer-tools").evaluateAll(
        groups => groups.map(group => group.getBoundingClientRect().toJSON())
      );
      assert(left.right <= right.left + 1 && right.right <= width);
      assert(Math.abs(left.y + left.height / 2 - right.y - right.height / 2) < 2);
    }
  }
  await more.click();
  await editor.getByRole("button", {name:/My tasks/}).click();
  await editor.locator(".project-todo[open] summary").waitFor();
  await page.keyboard.press("Escape");
  assert(await more.evaluate(b => b === document.activeElement));
  await editor.locator(".build-balance").click();
  await editor.getByRole("dialog", {name:"AI usage"}).waitFor();
  await page.keyboard.press("Escape");

  step = "editor plan and build";
  await choose("Plan");
  delay = 900;
  const planRequest = "Please plan the store navigation.";
  const beforePlan = requests.length;
  await dictateAndSend(page, editor, text, submit, requests, planRequest);
  if (!mobile) await btn("Stop generating").hover();
  const editPlan = thread.getByRole("button", {name:"Edit plan"});
  await editPlan.waitFor();
  assert.equal(payloads.at(-1).prompt, planRequest);
  assert.equal(requests.length, beforePlan + 1);
  assert.equal(await page.locator(".workspace-control-tooltip:visible").filter({hasText:"Stop generating"}).count(), 0);
  await editPlan.click();
  assert((await text.inputValue()).includes("Add a menu"));
  await text.fill("");
  delay = 750;
  await thread.getByRole("button", {name:"Build this plan"}).click();
  await thread.locator(".project-progress").waitFor();
  assert(await btn("Stop generating").isVisible());
  const review = thread.locator(".edit-review");
  await review.waitFor();
  assert.equal(payloads.at(-1).mode, "project");
  assert.deepEqual(payloads.at(-1).approvedSteps, ["Add a menu"]);
  assert.equal((await mode.innerText()).trim(), "Build");

  step = "compare versions and undo";
  const compare = review.getByRole("button", {name: "Compare"});
  await compare.click();
  const comparison = page.getByRole("dialog", {name: "Compare changes"});
  const control = name => comparison.getByRole("button", {name, exact: true});
  const version = name => comparison.locator('section[aria-label="' + name + '"]').frameLocator('iframe[title="Website preview"]');
  if (mobile) await control("Before").click();
  await version("Before").getByText("Test shop").waitFor();
  if (mobile) await control("After").click();
  await version("After").getByText("Updated shop").waitFor();
  await control("Desktop").click();
  await page.waitForFunction(() => {
    const frame = document.querySelector('.edit-compare [data-current=true] iframe');
    return frame?.clientWidth >= 1151;
  });
  await control("Mobile").click();
  assert(await version("After").locator("html").evaluate(el => el.clientWidth <= 390));
  if (!mobile) {
    await control("Expand Before").click();
    await control("Show both versions").click();
  }
  await control("Files").click();
  await comparison.getByText(/Updated shop/).first().waitFor();
  await page.keyboard.press("Escape");
  await comparison.waitFor({state:"hidden"});
  assert(await compare.evaluate(el => el === document.activeElement));
  await compare.click();
  await control("Keep current version").click();
  await compare.click();
  await control("Undo changes").click();
  await thread.getByText(/Edit undone/).waitFor();

  step = "preview selection";
  const pickImage = async () => {
    if (!await btn("Select website element").isVisible()) await more.click();
    await btn("Select website element").click();
    const preview = page.frameLocator('#project-preview-viewport iframe[data-inactive="false"]');
    await preview.locator("html[data-usebydev-selecting]").waitFor({state:"attached"});
    await preview.locator('[aria-label="Hero image"]').click();
    await preview.locator("[data-usebydev-selection-label]").waitFor();
    await page.getByRole("button", {name:"Add selected element to chat"}).click();
    await editor.locator(".project-selection-chip").getByText("Hero image").waitFor();
    await page.waitForFunction(() => document.activeElement?.id === "project-message");
  };
  await text.fill("Keep my draft.");
  await pickImage();
  await btn("Remove selected element").click();
  assert.equal(await text.inputValue(),"Keep my draft.");
  await pickImage();

  step = "editor retry";
  assert.equal((await mode.innerText()).trim(),"Build");
  fail = true;
  await text.fill("Update the product photo.");
  await submit.click();
  await thread.locator(".project-progress").waitFor();
  await text.fill("Keep this for later.");
  const failure = thread.locator(".project-request-failure");
  await failure.waitFor();
  fail = false;
  await failure.getByRole("button",{name:"Retry"}).click();
  await review.waitFor();
  assert.equal(await text.inputValue(),"Keep this for later.");
  assert.equal(payloads.at(-1).prompt,"Update the product photo.");
  assert(payloads.at(-1).brief.includes("Hero image"));
  assert.equal(payloads.at(-1).brief, payloads.at(-2).brief);
  assert.equal(await editor.locator(".project-selection-chip").count(), 0);
  await thread.evaluate(el => { el.scrollTop = 0; });
  await page.getByRole("button", {name:"Jump to latest"}).click();
  assert(await thread.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop < 4));
  await openBuild();
  assert.deepEqual(errors, []);
  console.log("pass");
} catch (error) {
  console.log("failed", step, Number(String(error.stack).match(/\.mjs:(\d+):/)?.[1] || 0));
  process.exitCode = 1;
} finally {
  await browser?.close();
}
