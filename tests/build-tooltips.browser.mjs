// Run with Chrome and playwright-core against a local production build.
// node tests/build-tooltips.browser.mjs <local port>
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const port = Number(process.argv[2]);
const origin = "http://127.0.0.1:" + port;
let browser;
let step = "setup";

try {
  assert(Number.isInteger(port) && port > 0 && port < 65536);
  const { chromium } = createRequire(import.meta.url)("playwright-core");
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
  page.setDefaultTimeout(8000);
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || route.request().method() !== "GET") return route.abort();
    if (url.pathname === "/api/auth/get-session") return route.fulfill({ json: null });
    return url.pathname.startsWith("/api/") ? route.abort() : route.continue();
  });

  await page.goto(origin + "/build");
  const footer = page.locator(".build-composer .composer-footer");
  const platforms = footer.locator(".platform-picker > summary");
  const plan = footer.locator(".plan-toggle");
  const options = footer.locator(".platform-options");
  const tooltip = page.locator(".workspace-control-tooltip");
  const input = page.locator("#brief");
  await footer.waitFor();
  await page.evaluate(() => document.fonts.ready);

  step = "toolbar labels";
  for (const control of [footer.locator(".import-menu > summary"), platforms, plan,
    footer.locator(".chat-toggle"), footer.locator(".mic-settings > summary"), footer.locator(".mic-button")]) {
    await control.hover();
    await tooltip.waitFor();
    assert.equal(await tooltip.innerText(), await control.getAttribute("aria-label"));
    const bar = await footer.boundingBox();
    assert((await tooltip.boundingBox()).y >= bar.y + bar.height);
  }

  step = "open platforms menu";
  await input.fill("Sample draft");
  await platforms.click();
  await options.waitFor();
  const before = await plan.boundingBox();
  await plan.hover();
  await tooltip.waitFor();
  const menu = await options.boundingBox();
  const hint = await tooltip.boundingBox();
  assert(menu.y + menu.height <= before.y);
  assert(hint.y >= before.y + before.height);
  assert.deepEqual(await plan.boundingBox(), before);
  assert.equal(await input.inputValue(), "Sample draft");

  step = "bottom edge";
  await page.mouse.move(0, 0);
  await page.setViewportSize({ width: 1280, height: 385 });
  const point = await plan.evaluate(async control => {
    let parent = control.parentElement;
    while (parent && parent.scrollHeight <= parent.clientHeight + 1) parent = parent.parentElement;
    const offset = control.getBoundingClientRect().bottom - window.innerHeight + 8;
    (parent ?? document.scrollingElement).scrollBy({ top: offset, behavior: "instant" });
    // Scroll and resize dismiss a tooltip. Let those events finish before hovering.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const rect = control.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
  await page.mouse.move(point.x, point.y);
  await tooltip.waitFor();
  const fallback = await tooltip.boundingBox();
  const panel = await options.boundingBox();
  assert(fallback.y + fallback.height <= (await plan.boundingBox()).y);
  assert(fallback.x + fallback.width <= panel.x || fallback.x >= panel.x + panel.width);

  step = "keyboard";
  await page.keyboard.press("Escape");
  await tooltip.waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await platforms.focus();
  if (await options.isVisible()) await page.keyboard.press("Escape");
  await page.keyboard.press("Tab");
  await tooltip.waitFor();
  assert(await plan.evaluate(el => document.activeElement === el));
  assert.equal(await tooltip.innerText(), "Plan mode");
  await page.keyboard.press("Escape");
  await tooltip.waitFor({ state: "hidden" });
  assert.equal(await input.inputValue(), "Sample draft");
  console.log("Build tooltip checks passed");
} catch {
  console.error("Build tooltip check failed during " + step);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
