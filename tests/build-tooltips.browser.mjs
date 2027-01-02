import { signInFixture } from "./workspace-session.mjs";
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
  const page = await browser.newPage({ viewport: { width: 1280, height: 960 }, serviceWorkers: "block" });
  await signInFixture(page.context(), origin);
  page.setDefaultTimeout(8000);
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || route.request().method() !== "GET") return route.abort();
    if (url.pathname === "/api/auth/get-session") return route.fulfill({ json: { user: { id: "fixture", emailVerified: true }, session: { userId: "fixture" } } });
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

  const box = page.locator(".build-composer");
  const frame = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  async function nearToolbar(control) {
    const bar = await footer.boundingBox();
    const button = await control.boundingBox();
    const label = await tooltip.boundingBox();
    const gap = label.y - (bar.y + bar.height);
    assert(gap >= 3 && gap <= 5);
    assert(label.y > button.y + button.height);
    assert(label.x <= button.x + button.width / 2 && label.x + label.width >= button.x + button.width / 2);
    const { width, height } = page.viewportSize();
    assert(label.x >= 0 && label.x + label.width <= width && label.y + label.height <= height);
  }
  async function belowComposer(popup) {
    const form = await box.boundingBox();
    const rect = await popup.boundingBox();
    const border = await box.evaluate(el => el.offsetHeight - el.clientHeight - el.clientTop);
    assert(Math.abs(rect.y - form.y - form.height + border - 8) < 0.5);
    const { width, height } = page.viewportSize();
    assert(rect.x >= 0 && rect.x + rect.width <= width && rect.y + rect.height <= height);
  }

  async function checkMicrophone() {
    const popup = footer.locator(".mic-panel");
    await belowComposer(popup);
    const button = await mic.boundingBox();
    const panel = await popup.boundingBox();
    assert.equal(await mic.evaluate(el => getComputedStyle(el, "::before").content), "none");
    if (page.viewportSize().width >= 1024) {
      const viewAll = page.locator(".projects-heading .view-all");
      const projects = await viewAll.count() ? await viewAll.boundingBox() : null;
      const end = projects ? Math.min(button.x + button.width, projects.x - 8) : button.x + button.width;
      assert(Math.abs(panel.x + panel.width - end) <= 1);
    } else {
      assert(panel.x <= button.x && panel.x + panel.width >= button.x + button.width - 1);
    }
  }

  step = "toolbar labels";
  const attachments = footer.locator(".import-menu > summary");
  const mic = footer.locator(".mic-settings > summary");
  for (const control of [attachments, platforms, plan, footer.locator(".smart-toggle"), mic,
    footer.locator(".mic-button"), footer.locator(".create")]) {
    const before = await box.boundingBox();
    const expected = await control.evaluate(el => el.innerText.trim() ? el.title : el.getAttribute("aria-label"));
    await control.hover();
    await tooltip.waitFor();
    assert.equal(await tooltip.innerText(), expected);
    await nearToolbar(control);
    assert.deepEqual(await box.boundingBox(), before);
  }

  step = "open platforms menu";
  await input.fill("Sample draft");
  for (const [control, popup] of [
    [platforms, options], [plan, footer.locator(".plan-panel")],
    [attachments, footer.locator(".import-panel")], [mic, footer.locator(".mic-panel")],
  ]) {
    const before = await control.boundingBox();
    await popup.evaluate(el => {
      const observer = new MutationObserver(() => {
        observer.disconnect();
        requestAnimationFrame(() => { el.dataset.firstHeight = String(el.getBoundingClientRect().height); });
      });
      observer.observe(el.closest("details"), { attributes: true, attributeFilter: ["open"] });
    });
    await control.click();
    await popup.waitFor();
    await frame();
    assert.equal((await popup.boundingBox()).height, Number(await popup.getAttribute("data-first-height")));
    if (control === mic) await checkMicrophone();
    else await belowComposer(popup);
    await (control === plan ? platforms : plan).hover();
    await page.waitForTimeout(240);
    assert.equal(await tooltip.isVisible(), false);
    assert.deepEqual(await control.boundingBox(), before);
    assert.equal(await input.inputValue(), "Sample draft");
    await page.keyboard.press("Escape");
    await popup.waitFor({ state: "hidden" });
  }

  step = "bottom edge";
  await page.mouse.move(0, 0);
  await page.setViewportSize({ width: 1024, height: 650 });
  await frame();
  await plan.hover();
  await tooltip.waitFor();
  await nearToolbar(plan);
  await platforms.click();
  await options.waitFor();
  // The picker opens above the toolbar when the space below is limited.
  // It only needs to scroll when it cannot fit in the available space.
  await frame();
  assert(await options.evaluate(menu => {
    const area = menu.closest(".build").getBoundingClientRect();
    const bar = menu.closest(".composer-footer").getBoundingClientRect();
    const box = menu.getBoundingClientRect();
    return menu.hasAttribute("data-up") && box.top >= area.top && box.bottom <= bar.top &&
      bar.top - box.bottom <= 9 && box.right <= area.right && box.left >= area.left;
  }));
  await page.setViewportSize({ width: 1024, height: 320 });
  await platforms.scrollIntoViewIfNeeded();
  await frame();
  await page.waitForFunction(() => {
    const menu = document.querySelector(".platform-options");
    return menu.scrollHeight > menu.clientHeight && menu.getBoundingClientRect().bottom <= window.innerHeight;
  });
  await options.locator("label").last().scrollIntoViewIfNeeded();
  assert(await options.locator("label").last().evaluate(el => el.getBoundingClientRect().bottom <= window.innerHeight));
  await page.keyboard.press("Escape");

  step = "keyboard";
  await page.mouse.move(0, 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await frame();
  await platforms.focus();
  await page.keyboard.press("Tab");
  await tooltip.waitFor();
  assert(await plan.evaluate(el => document.activeElement === el));
  assert.equal(await tooltip.innerText(), await plan.getAttribute("aria-label"));
  await nearToolbar(plan);
  await page.keyboard.press("Enter");
  await footer.locator(".plan-panel").waitFor();
  await frame();
  await belowComposer(footer.locator(".plan-panel"));
  await page.keyboard.press("Escape");
  await tooltip.waitFor({ state: "hidden" });

  step = "microphone settings";
  await mic.focus();
  await page.keyboard.press("Enter");
  await footer.locator(".mic-panel").waitFor();
  await frame();
  await checkMicrophone();
  await page.keyboard.press("Escape");
  await footer.locator(".mic-panel").waitFor({ state: "hidden" });
  assert(await mic.evaluate(el => document.activeElement === el));
  assert.equal(await input.inputValue(), "Sample draft");
  step = "Smart hints";
  const smart = footer.locator(".smart-toggle");
  const hints = page.locator(".smart-hint");
  const stack = page.locator(".smart-hints");
  await page.evaluate(() => {
    let attempt = 0;
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      async writeText(value) {
        if (value !== document.querySelector(".smart-hint > span").textContent || !attempt++) throw new Error();
      },
    } });
  });
  for (const [width, height, clicks] of [[390, 844, 10], [1440, 960, 10], [2160, 1170, 13]]) {
    await page.setViewportSize({ width, height });
    await input.fill("");
    await page.locator("main.build").evaluate(el => { el.scrollTop = 0; });
    await frame();
    const before = await smart.boundingBox();
    await smart.click();
    const first = await hints.first().elementHandle();
    assert.equal(await hints.count(), 1);
    for (let i = 2; i <= clicks; i++) {
      await smart.click();
      assert.equal(await hints.count(), i);
    }
    await stack.evaluate(async el => {
      await Promise.all(el.getAnimations({ subtree: true }).map(animation => animation.finished));
    });
    assert(await hints.last().evaluate((el, original) => el === original, first));
    assert.deepEqual(await smart.boundingBox(), before);
    assert(await input.evaluate(el => document.activeElement === el));
    // Count fully visible cards, not just the elements in a scrollable list.
    assert.equal(await stack.evaluate(el => {
      const box = el.getBoundingClientRect();
      const bar = document.querySelector(".composer-footer").getBoundingClientRect();
      return [...el.querySelectorAll(".smart-hint")].filter(card => {
        const r = card.getBoundingClientRect();
        return r.top >= Math.max(0, box.top) - 1 && r.bottom <= Math.min(innerHeight, box.bottom) + 1 &&
          (r.left >= bar.right || r.bottom <= bar.top || r.top >= bar.bottom) &&
          card.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }).length;
    }), clicks);
    const copy = hints.first().getByRole("button", { name: "Copy message" });
    const position = await copy.boundingBox();
    await copy.click();
    if (width === 390) {
      await hints.first().locator(".draft-error").waitFor();
      assert.deepEqual(await copy.boundingBox(), position);
      await copy.click();
    }
    await hints.first().getByRole("button", { name: "Copied" }).waitFor();
    await hints.nth(1).getByRole("button", { name: "Dismiss hint" }).click();
    assert.equal(await hints.count(), clicks - 1);
    await page.keyboard.press("Escape");
    assert.equal(await hints.count(), clicks - 2);
    await input.fill("Build a travel guide");
    assert.equal(await hints.count(), 0);
    await smart.click();
    await page.locator(".smart-apply").click();
    assert((await input.inputValue()).startsWith("Build a travel guide."));
    await page.locator(".smart-undo").click();
    assert.equal(await input.inputValue(), "Build a travel guide");
  }
  console.log("Build tooltip checks passed");
} catch {
  console.error("Build tooltip check failed during " + step);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
