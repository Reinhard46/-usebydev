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
  await page.close();
}

const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--disable-back-forward-cache"] });
try {
  for (const width of [1440, 390]) await check(browser, width);
} finally {
  await browser.close();
}
