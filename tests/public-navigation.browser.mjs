// Run against a local production build with node tests/public-navigation.browser.mjs <port>.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const port = Number(process.argv[2]);
assert(Number.isInteger(port) && port > 0 && port < 65536);
const origin = "http://127.0.0.1:" + port;
const destinations = [
  ["Resources", "Help Centre", "/help"],
  ["Company", "About UseByDev", "/about"],
  [null, "Terms of Service", "/legal/terms-of-service"],
  [null, "Privacy Policy", "/legal/privacy-policy"],
  [null, "Cookie Policy", "/legal/cookie-policy"],
];

function watchOpening() {
  const opening = window.opening = { loader: false, shifts: 0 };
  const sample = () => {
    if (document.querySelector(".page-skeleton:not(.page-reload-screen), [data-page-reloading]")) opening.loader = true;
    if (document.readyState !== "complete") requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
  new PerformanceObserver(entries => {
    for (const entry of entries.getEntries()) {
      if (!entry.hadRecentInput) opening.shifts += entry.value;
    }
  }).observe({ type: "layout-shift", buffered: true });
}

async function stable(page, label) {
  await page.locator("main h1").first().waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  const { loader, shifts } = await page.evaluate(() => window.opening);
  assert.equal(loader, false, label + " showed the workspace loader");
  assert.equal(shifts, 0, label + " moved after first paint");
  assert(await page.evaluate(() => {
    const root = document.scrollingElement;
    const style = getComputedStyle(root);
    return style.overscrollBehaviorY === "none" && style.overscrollBehaviorX === "none" &&
      root.scrollWidth <= root.clientWidth;
  }), label + " can overscroll");
}

async function checkModalScroll(page) {
  const opener = page.locator("footer").getByRole("button", { name: "Cookie preferences" });
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  const position = () => page.locator("footer").evaluate(el => {
    const { left, width } = el.getBoundingClientRect();
    return [scrollX, scrollY, left, width];
  });
  const before = await position();
  assert(before[1] > 0);
  await opener.click();
  const dialog = page.locator("dialog:modal");
  await dialog.waitFor();
  assert(await dialog.evaluate(el => getComputedStyle(el).overscrollBehaviorY === "none" &&
    getComputedStyle(document.scrollingElement).overflowY === "hidden"));
  await page.mouse.move(6, 240);
  await page.mouse.wheel(0, -200);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.deepEqual(await position(), before);

  // A short viewport still needs access to the bottom of the dialog.
  await page.setViewportSize({ width: page.viewportSize().width, height: 430 });
  assert(await dialog.evaluate(el => el.scrollHeight > el.clientHeight));
  await page.mouse.move(page.viewportSize().width / 2, 210);
  await page.mouse.wheel(0, 180);
  await page.waitForFunction(() => document.querySelector("dialog:modal")?.scrollTop > 0);
  await page.setViewportSize({ width: page.viewportSize().width, height: 844 });
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.deepEqual(await position(), before);
  assert(await opener.evaluate(el => el === document.activeElement));
  await page.mouse.wheel(0, -200);
  await page.waitForFunction(y => scrollY < y, before[1]);
}

async function checkReaderHeader(page) {
  const reader = page.locator(".legal-document-page");
  async function checkBrand() {
    const brand = reader.getByRole("link", { name: "UseByDev home" });
    await brand.locator('img[src="/favicon.svg"]').evaluate(img => img.decode());
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await brand.locator("strong").innerText(), "UseByDev");
    assert(await brand.locator("strong").isVisible());
    assert.equal(await brand.locator("small").isVisible(), page.viewportSize().width > 680);
    assert(await reader.locator(".legal-document-top-inner").evaluate(header => {
      const brand = header.querySelector(".legal-brand").getBoundingClientRect();
      const back = header.querySelector(".legal-back").getBoundingClientRect();
      const search = header.querySelector(".legal-search-trigger").getBoundingClientRect();
      return brand.left >= 0 && (brand.right <= back.left || brand.bottom <= back.top)
        && back.right <= search.left && search.right <= innerWidth;
    }), "Reader brand and navigation must fit without overlap");
  }

  await page.goto(origin + "/login?next=/settings/security#read-cookie-policy");
  await checkBrand();
  await reader.getByRole("button", { name: "Search", exact: true }).click();
  await reader.locator("#legal-search-query").fill("Third-Party Licenses");
  await reader.locator(".legal-search-results a").click();
  await reader.getByRole("heading", { name: "Third-Party Licenses", exact: true }).waitFor();
  await checkBrand();
  await reader.getByRole("button", { name: "Close", exact: true }).click();
  await reader.waitFor({ state: "detached" });

  await page.goto(origin + "/legal/third-party-licenses");
  await checkBrand();
  if (page.viewportSize().width === 390) {
    await page.setViewportSize({ width: 320, height: 640 });
    await checkBrand();
    await page.evaluate(() => { document.documentElement.style.fontSize = "125%"; });
    await checkBrand();
  }
}

async function checkGuestDestinations(page) {
  const reader = page.locator("dialog.legal-reader-dialog[open]");
  await page.goto(origin + "/login?next=/settings/security#read-cookie-policy");
  await reader.waitFor();
  const mobile = page.viewportSize().width <= 680;
  if (mobile) await reader.getByText("Browse documents and help", { exact: true }).click();
  const sidebar = reader.locator(mobile ? "details.legal-mobile-nav[open]" : ".legal-document-navigation");
  const links = await sidebar.locator("a").evaluateAll(items => items.map(a => a.getAttribute("href")));
  assert(links.includes("/#projects") && links.includes("/about") && links.includes("/help#contact"));
  assert(links.includes("/help#skills") && links.includes("/help#knowledge"));
  assert(!links.some(href => href.startsWith("/settings/")));
  assert.equal(links.filter(href => href.startsWith("/legal/")).length, 6);

  await reader.locator(".legal-search-trigger").click();
  await reader.locator("#legal-search-query").fill("Projects");
  await reader.getByRole("dialog", { name: "Search documents and help" })
    .getByRole("link", { name: "Explore projects" }).waitFor();
  await reader.locator("#legal-search-query").fill("GitHub");
  await reader.locator('.legal-search-results a[href="/help#source-control"]').waitFor();
  await page.keyboard.press("Escape");
  await sidebar.getByRole("link", { name: "Native apps" }).click();
  await page.waitForURL(origin + "/help#native-apps");
  await page.locator("details#native-apps[open]").waitFor();
  assert(await page.evaluate(() => {
    const box = document.querySelector("#native-apps summary").getBoundingClientRect();
    return box.top >= 0 && box.bottom <= innerHeight;
  }));
  const topics = await page.locator("[data-help-topic], #contact").evaluateAll(items => items.map(e => "/help#" + e.id));
  for (const href of links.filter(href => href.startsWith("/help#"))) assert(topics.includes(href), href);
  await page.reload();
  await page.locator("details#native-apps[open]").waitFor();

  await page.goto(origin + "/legal");
  assert.equal(await page.getByRole("navigation", { name: "Legal documents" }).getByRole("link").count(), 6);
  await page.getByRole("link", { name: /Data Processing Addendum/ }).click();
  await page.getByRole("link", { name: "Request a reply without signing in" }).click();
  await page.waitForURL(origin + "/help#contact");
  await page.locator("#contact textarea").waitFor();
  assert.equal(await page.locator("input[type=password]").count(), 0);

  await page.goto(origin + "/login?next=/settings/security#read-cookie-policy");
  await reader.getByRole("link", { name: "Open cookie preferences" }).click();
  const cookies = page.locator('dialog[data-panel="cookies"][open]');
  await cookies.waitFor();
  await page.keyboard.press("Escape");
  await cookies.waitFor({ state: "detached" });
  await page.waitForURL(origin + "/legal/cookie-policy");
}

async function check(browser, width) {
  const mobile = width <= 800;
  const page = await browser.newPage({
    viewport: { width, height: 844 }, isMobile: mobile, hasTouch: mobile, serviceWorkers: "block",
  });
  page.setDefaultTimeout(10000);
  await page.addInitScript(watchOpening);
  // Force a late font download even on localhost.
  await page.route("**/*.woff2", async route => {
    await new Promise(resolve => setTimeout(resolve, 450));
    await route.continue();
  });
  await page.goto(origin);
  await stable(page, "Home");
  const footer = page.locator("footer");
  const question = page.locator("#faq details").first();
  assert.equal(await question.evaluate(el => el.open), !mobile);
  await question.locator("summary").click();

  for (const [group, name, path] of destinations) {
    if (mobile && group) await footer.getByRole("button", { name: group, exact: true }).click();
    if (name === "Cookie Policy") await footer.getByRole("button", { name: "Cookie preferences" }).click();
    const link = page.getByRole("link", { name, exact: true }).last();
    await link.scrollIntoViewIfNeeded();
    const y = await page.evaluate(() => scrollY);
    await link.click();
    await page.waitForURL(origin + path);
    await stable(page, name);
    await page.reload();
    await stable(page, name + " reload");

    await page.goBack();
    await stable(page, "Back from " + name);
    assert(Math.abs(await page.evaluate(() => scrollY) - y) <= 1, name + " reset the scroll position");
    assert.equal(await question.evaluate(el => el.open), mobile);
    if (mobile && group) assert(await link.isVisible(), name + " closed its footer group");
  }
  await checkModalScroll(page);
  await checkGuestDestinations(page);
  await checkReaderHeader(page);
  await page.close();
}

const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--disable-back-forward-cache"] });
try {
  for (const width of [1440, 390]) await check(browser, width);
} finally {
  await browser.close();
}
