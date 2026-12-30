// Run against a local production build with node tests/public-home.browser.mjs <port>.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const port = Number(process.argv[2]);
assert(Number.isInteger(port) && port > 0 && port < 65536);
const origin = "http://127.0.0.1:" + port;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const link = (scope, name) => scope.getByRole("link", { name, exact: true });

async function checkGuest(width) {
  const mobile = width <= 800;
  const page = await browser.newPage({
    viewport: { width, height: 844 }, isMobile: mobile, hasTouch: mobile, reducedMotion: "reduce", serviceWorkers: "block",
  });
  page.setDefaultTimeout(8000);
  const footer = page.locator("footer");
  const panel = page.locator("dialog[open]");
  const idea = page.locator("#template-idea");
  const prompt = page.locator("#idea textarea");
  const requests = [];
  await page.route("**/api/auth/workspace-legal/contact", async route => {
    requests.push(route.request().postDataJSON());
    await new Promise(resolve => setTimeout(resolve, 200));
    const received = requests.length > 1;
    await route.fulfill({ status: received ? 200 : 503, json: { received } });
  });
  await page.goto(origin);
  await page.waitForLoadState("networkidle");
  if (mobile) await button(footer, "Product").click();
  await link(footer, "Templates").click();
  await idea.fill("A blue tea shop");
  const templates = page.locator("#templates button[aria-pressed]");
  const height = () => page.locator("#template-preview").evaluate(element => element.offsetHeight);
  const initial = await height();
  assert.equal(await templates.count(), 8);
  for (const choice of await templates.all()) {
    await choice.click();
    assert.equal(await choice.getAttribute("aria-pressed"), "true");
    assert.equal(await height(), initial);
  }
  await templates.first().click();
  assert.equal(await idea.inputValue(), "A blue tea shop");
  await prompt.fill("Keep this");
  await button(page, "Add to my idea").click();
  assert(await prompt.evaluate(field => field === document.activeElement));
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await prompt.inputValue(), "Keep this\n\nA blue tea shop");

  if (mobile) await button(footer, "Resources").click();
  await button(footer, "Contact support").click();
  await panel.getByLabel("Reply email").fill("guest@example.invalid");
  await panel.getByRole("combobox").click();
  await panel.getByRole("option", { name: "Privacy question" }).click();
  await panel.locator("textarea").fill("Where can I review my data?");
  const send = button(panel, "Send message");
  await send.click();
  await send.dispatchEvent("click");
  await page.keyboard.press("Escape");
  await panel.getByText(/couldn’t confirm/).waitFor();
  assert.equal(requests.length, 1);
  assert.equal(await panel.locator("textarea").inputValue(), "Where can I review my data?");
  await send.click();
  await panel.getByText(/Support received/).waitFor();
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[0], requests[1]);
  assert.equal(requests[1].topic, "privacy");
  assert.equal(requests[1].message, "Where can I review my data?");
  await page.keyboard.press("Escape");
  await button(footer, "Cookie preferences").click();
  const functional = panel.getByRole("switch", { name: "Functional" });
  await functional.focus();
  await page.keyboard.press("Space");
  await button(panel, "Save preferences").click();
  await page.keyboard.press("Escape");
  await button(footer, "Cookie preferences").click();
  assert(await functional.isChecked());
  await page.keyboard.press("Escape");

  await link(footer, "Help Centre").click();
  await page.getByRole("heading", { name: "Help Centre" }).waitFor();
  for (const title of ["Privacy Policy", "Terms of Service"]) {
    await link(footer, title).click();
    await page.getByRole("heading", { name: title, exact: true }).waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.close();
}

try {
  for (const width of [1280, 390, 320]) await checkGuest(width);
} finally {
  await browser.close();
}
