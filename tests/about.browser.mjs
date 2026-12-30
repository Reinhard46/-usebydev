import { signInFixture } from "./workspace-session.mjs";
// Run with Chrome and playwright-core against a local production build.
// node tests/about.browser.mjs <local port>
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const port = Number(process.argv[2]);
const origin = "http://127.0.0.1:" + port;
let step = "setup";
let browser;

async function checkAbout(viewport) {
  const context = await browser.newContext({ viewport, serviceWorkers: "block" });
  const user = { emailVerified: true, id: "about-example", name: "Sample" };
  let offline = false;
  let failures = 0;
  let errors = 0;
  await signInFixture(context, origin);
  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin || request.method() !== "GET") return route.abort();
    if (url.pathname === "/api/auth/get-session") {
      if (offline) {
        failures++;
        return route.fulfill({ status: 503, json: {} });
      }
      return route.fulfill({ json: { user, session: { userId: user.id } } });
    }
    if (url.pathname === "/api/auth/workspace-support") {
      return route.fulfill({ json: { accountId: user.id, tickets: [] } });
    }
    if (url.pathname.startsWith("/api/") && url.pathname !== "/api/legal") return route.abort();
    return route.continue();
  });
  await context.addInitScript(() => {
    window.attempts = [];
    Object.defineProperty(navigator, "clipboard", { value: {
      writeText: value => new Promise((resolve, reject) => {
        const preview = document.querySelector(".ub-about-info pre").textContent;
        window.attempts.push({ resolve, reject, matches: preview === value && value.split("\n").length === 3 });
      }),
    } });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", () => errors++);
  const main = page.locator("main.about-page");
  const control = id => main.locator('[data-about-control="' + id + '"]');
  const ready = () => page.waitForSelector("html:not([data-page-reloading]) main.about-page");
  const focused = button => button.evaluate(el => document.activeElement === el);
  const top = () => page.evaluate(() => window.scrollY);
  const open = () => main.locator("button[aria-expanded=true]").count();
  const still = async (button, y) => {
    assert.equal(await open(), 4);
    assert(await focused(button));
    assert(Math.abs(await top() - y) <= 1);
  };

  step = "copy feedback";
  await page.goto(origin + "/settings/about");
  await ready();
  const copy = control("copy");
  await control("system").click();
  await copy.waitFor();
  await copy.press("Enter");
  await copy.press("Enter");
  assert(await page.evaluate(() => window.attempts.length === 1 && window.attempts[0].matches));
  await copy.press("Escape");
  await control("system").click();
  await copy.click();
  await page.evaluate(() => window.attempts[1].resolve());
  await main.getByText("System info copied.", { exact: true }).waitFor();
  await page.evaluate(() => window.attempts[0].reject());
  assert(await focused(copy));
  assert.equal(await main.locator("textarea").count(), 0);

  step = "manual copy and retry";
  await copy.click();
  await page.evaluate(() => window.attempts[2].reject());
  const manual = main.locator("textarea");
  await manual.waitFor();
  assert(await manual.evaluate(el => el.readOnly && el === document.activeElement &&
    el.selectionStart === 0 && el.selectionEnd === el.value.length && el.value.length > 0));
  assert(await main.getByRole("status").filter({ hasText: "Copy failed" }).isVisible());
  await copy.click();
  await page.evaluate(() => window.attempts[3].resolve());
  await main.getByText("System info copied.", { exact: true }).waitFor();
  assert.equal(await manual.count(), 0);

  step = "late failure";
  await copy.click();
  await control("history").focus();
  await page.evaluate(() => window.attempts[4].reject());
  await manual.waitFor();
  assert(await focused(control("history")));
  await control("system").click();
  await control("system").click();
  assert.equal(await manual.count(), 0);

  step = "account reconnect";
  for (const id of ["history", "problem", "feature"]) await control(id).click();
  // Wait for the disclosure animation before measuring the reading position.
  await main.evaluate(el => Promise.all(el.getAnimations({ subtree: true })
    .filter(animation => animation.transitionProperty === "grid-template-rows")
    .map(animation => animation.finished)));
  const trigger = control("support-feature");
  await trigger.scrollIntoViewIfNeeded();
  await trigger.focus();
  const y = await top();
  const first = await main.elementHandle();
  offline = true;
  await context.setOffline(true);
  await context.setOffline(false);
  await page.waitForFunction(el => !el.isConnected, first);
  assert(failures > 0);
  await still(trigger, y);
  offline = false;

  step = "reload";
  await page.reload();
  await ready();
  assert.equal(await open(), 4);
  assert(Math.abs(await top() - y) <= 1);

  step = "legal reader";
  const terms = control("terms");
  await terms.click();
  const reader = page.locator(".legal-reader-dialog[open]");
  await reader.waitFor();
  await page.keyboard.press("Escape");
  await reader.waitFor({ state: "hidden" });
  assert(await focused(terms));

  step = "Support and browser history";
  await trigger.scrollIntoViewIfNeeded();
  const before = await top();
  await trigger.click();
  for (let visit = 0; visit < 2; visit++) {
    if (visit) await page.goForward();
    const subject = page.locator(".support-new-ticket input[required]").first();
    await subject.waitFor();
    assert.equal(await subject.inputValue(), "Feature suggestion");
    assert.equal(await page.locator(".support-new-ticket textarea").inputValue(), "");
    assert.equal(await main.count(), 0);
    assert.equal(await page.getByText("Leaving Support clears unsent drafts.").count(), 0);
    await page.goBack();
    await ready();
    await still(trigger, before);
  }
  assert.equal(errors, 0);
  await context.close();
}

try {
  assert(Number.isInteger(port) && port > 0 && port < 65536);
  const { chromium } = createRequire(import.meta.url)("playwright-core");
  browser = await chromium.launch({ channel: "chrome", headless: true });
  await checkAbout({ width: 390, height: 844 });
  await checkAbout({ width: 1440, height: 800 });
  console.log("About browser checks passed");
} catch {
  console.error("About browser check failed during " + step);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
