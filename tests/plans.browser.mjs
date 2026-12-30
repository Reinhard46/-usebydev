import { signInFixture } from "./workspace-session.mjs";
// Run against a local production build with Chrome and playwright-core installed.
// node tests/plans.browser.mjs <local port>
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const port = Number(process.argv[2]);
const origin = "http://127.0.0.1:" + port;
let browser;
let step = "local browser setup";
try {
  assert(Number.isInteger(port) && port > 0 && port < 65536);
  const { chromium } = createRequire(import.meta.url)("playwright-core");
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  let unavailable = false;
  let errors = 0;
  await signInFixture(context, origin);
  await context.route("**/*", route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin || req.method() !== "GET") return route.abort();
    if (url.pathname === "/api/auth/get-session") {
      return route.fulfill(unavailable ? { status: 503, json: {} } : { json: { user: { id: "fixture", emailVerified: true }, session: { userId: "fixture" } } });
    }
    return url.pathname.startsWith("/api/") ? route.abort() : route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", () => errors++);
  const main = page.locator("main.plans-page");
  const compare = main.getByRole("button", { name: "Compare" });
  const question = main.locator("summary").last();
  const ready = () => page.waitForSelector("html:not([data-page-reloading]) main.plans-page");
  const checkView = async () => {
    assert.equal(await compare.getAttribute("aria-pressed"), "true");
    assert.equal(await main.locator("details[open]").count(), 1);
    assert.equal(await main.getByRole("cell", { name: "Included", exact: true }).count(), 22);
  };

  step = "keyboard and comparison";
  await page.goto(origin + "/settings/plans");
  await ready();
  await compare.press("Space");
  await question.press("Enter");
  await question.scrollIntoViewIfNeeded();
  await checkView();

  step = "reconnect and retry";
  const top = await page.evaluate(() => window.scrollY);
  unavailable = true;
  await context.setOffline(true);
  await context.setOffline(false);
  const retry = main.getByRole("button", { name: "Retry" });
  await retry.waitFor();
  await checkView();
  assert(await question.evaluate(el => el === document.activeElement));
  assert(Math.abs(await page.evaluate(() => window.scrollY) - top) <= 1);
  unavailable = false;
  await retry.click();
  await retry.waitFor({ state: "hidden" });
  await checkView();

  step = "reload and Billing";
  await page.reload();
  await ready();
  await checkView();
  await main.getByRole("button", { name: "Billing & Usage" }).click();
  const billing = page.locator("main.billing-page");
  await billing.getByRole("button", { name: "Plans & Credits" }).click();
  await ready();
  await checkView();

  step = "landscape headings";
  await page.setViewportSize({ width: 844, height: 390 });
  await main.locator("tbody tr").last().evaluate(el => el.scrollIntoView({ block: "end" }));
  assert(await main.locator("thead").evaluate(el =>
    el.getBoundingClientRect().top >= document.querySelector(".topbar").getBoundingClientRect().bottom - 1));

  step = "enlarged text";
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  assert(await main.evaluate(el => [el, ...el.querySelectorAll("button, th, td")]
    .every(cell => cell.clientWidth <= 1 || cell.scrollWidth <= cell.clientWidth + 1)));
  assert.equal(errors, 0);
  console.log("Plans browser checks passed");
} catch {
  console.error("Plans browser check failed during " + step);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
