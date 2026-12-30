// Run against a local production build with node tests/public-sign-in.browser.mjs <port>.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";

const port = Number(process.argv[2]);
assert(Number.isInteger(port) && port > 0 && port < 65536);
const origin = "http://127.0.0.1:" + port;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const button = (scope, name) => scope.getByRole("button", { name, exact: true });

async function checkResetLayout(page, byLink) {
  // Hold hydration so we can measure the actual server-rendered form.
  const { promise, resolve } = Promise.withResolvers();
  const holdScripts = async route => {
    if (route.request().resourceType() === "script") await promise;
    await route.fallback();
  };
  await page.route("**/*", holdScripts);
  if (byLink) await page.addInitScript(() => {
    if (location.pathname === "/reset-password") history.replaceState(null, "", "#reset=" + crypto.randomUUID());
  });
  const card = page.locator(".auth-screen-card");
  const code = card.locator("#auth-code");
  let first;
  try {
    await page.goto(origin + "/reset-password", { waitUntil: "commit" });
    await card.locator("#auth-password:disabled").waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    assert.equal(await code.isVisible(), !byLink);
    first = await card.boundingBox();
  } finally {
    resolve();
  }
  await card.locator("#auth-password:enabled").waitFor();
  assert.equal(await code.isVisible(), !byLink);
  assert.deepEqual(await card.boundingBox(), first);
  assert(await page.evaluate(() => !location.hash));
  await page.unroute("**/*", holdScripts);
}

async function check(width) {
  const page = await browser.newPage({
    viewport: { width, height: width === 320 ? 568 : 844 },
    isMobile: width < 800, hasTouch: width < 800, serviceWorkers: "block",
  });
  page.setDefaultTimeout(6500);
  let mode = "preview";
  let submits = 0;
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/auth/availability") {
      if (mode === "offline") return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: { configured: true, mail: mode === "ready" } });
    }
    if (url.pathname === "/api/auth/sign-in/email") {
      submits++;
      await new Promise(resolve => setTimeout(resolve, 450));
      return route.fulfill({ status: 429, json: { message: "Busy" } });
    }
    return request.method() === "GET" ? route.continue() : route.abort();
  });

  await page.goto(origin);
  await page.waitForLoadState("networkidle");
  const build = button(page.locator("#idea"), "Build");
  const dialog = page.locator("dialog.account-dialog[open]");
  const email = dialog.locator("#auth-email");
  const password = dialog.locator("#auth-password");
  const submit = button(dialog, "Sign in");
  const top = () => submit.evaluate(el => el.getBoundingClientRect().top);
  const initialDraft = "A map of local bookshops";
  await page.locator("#idea textarea").fill(initialDraft);
  await build.click();
  await dialog.getByText(/Existing accounts only/).waitFor();
  assert.equal(await button(dialog, "Create account").count(), 0);
  assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  const resting = await top();
  await submit.click();
  assert(await email.evaluate(el => document.activeElement === el && el.getAttribute("aria-invalid") === "true"));
  assert.equal(await top(), resting);
  await email.fill("audit@example.invalid");
  await submit.click();
  assert(await password.evaluate(el => document.activeElement === el));
  await button(dialog, "Forgot password?").click();
  await dialog.getByText("Password recovery will be available when UseByDev launches.").waitFor();
  assert.equal(await dialog.locator("form").count(), 0);
  assert.equal(await page.locator(".page-skeleton:visible").count(), 0);
  await button(dialog, "Back to sign in").click();
  assert.equal(await dialog.locator('[role="alert"]').count(), 0);
  await button(dialog, "Keep exploring").click();
  assert(await build.evaluate(el => document.activeElement === el));
  assert.equal(await page.locator("#idea textarea").inputValue(), initialDraft);

  mode = "offline";
  await build.click();
  await button(dialog, "Retry").waitFor();
  assert(await submit.isDisabled());
  mode = "ready";
  await button(dialog, "Retry").click();
  await dialog.locator("#auth-email:enabled").waitFor();
  await email.fill("audit@example.invalid");
  const dummy = randomUUID();
  await password.fill(dummy);
  await button(dialog, "Show password").click();
  assert(await password.evaluate(el => el.type === "text"));
  await button(dialog, "Hide password").click();
  await button(dialog, "Create account").click();
  assert(await password.evaluate(el => !el.value && el.type === "password"));
  await password.fill(dummy);
  await button(dialog, "Back to sign in").click();
  assert(await password.evaluate(el => !el.value));
  await button(dialog, "Forgot password?").click();
  assert.equal(await email.inputValue(), "audit@example.invalid");
  await button(dialog, "Use an email code instead").click();
  await button(dialog, "Send reset code").waitFor();
  await button(dialog, "Back to sign in").click();
  assert.equal(page.url(), origin + "/");
  await password.fill(dummy);
  await submit.click();
  await dialog.locator("form").dispatchEvent("submit");
  await page.keyboard.press("Escape");
  await dialog.getByRole("alert").filter({ hasText: /wait a few minutes/ }).waitFor();
  assert.equal(submits, 1);
  assert(await password.evaluate(el => !!el.value));
  await email.fill("updated@example.invalid");
  assert.equal(await dialog.locator('[role="alert"]').count(), 0);
  assert(await submit.isEnabled());
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });

  // Direct recovery links share the homepage backdrop and keep the original return destination.
  mode = "preview";
  const next = "/settings/security";
  await page.goto(origin + "/login?next=" + encodeURIComponent(next));
  const forgot = page.locator('a[href="/forgot-password?next=' + encodeURIComponent(next) + '"]');
  await forgot.click();
  await page.waitForURL(url => url.pathname === "/forgot-password");
  const back = dialog.getByRole("link", { name: "Back to sign in" });
  async function checkRecovery() {
    await dialog.getByRole("heading", { name: "Forgot password?" }).waitFor();
    await page.locator("#idea").waitFor();
    assert(await dialog.evaluate(el => el.matches(":modal") && el.scrollWidth <= el.clientWidth &&
      getComputedStyle(el, "::backdrop").backdropFilter.includes("blur")));
    await page.waitForFunction(() => document.activeElement?.id === "account-dialog-title");
    assert.equal(new URL(await back.getAttribute("href"), origin).searchParams.get("next"), next);
  }
  await checkRecovery();
  await page.reload();
  await checkRecovery();
  await back.click();
  await page.waitForURL(url => url.pathname === "/login" && url.searchParams.get("next") === next);
  await forgot.waitFor();
  await page.goto(origin + "/forgot-password");
  await page.waitForFunction(() => document.activeElement?.id === "account-dialog-title");
  if (width === 1440) await page.keyboard.press("Escape");
  else await button(dialog, "Close dialog").click();
  await page.waitForURL(origin + "/");
  await dialog.waitFor({ state: "detached" });
  await page.waitForFunction(draft => document.querySelector("#idea textarea")?.value === draft, initialDraft);
  await checkResetLayout(page, false);
  await checkResetLayout(page, true);
  await page.close();
}

try {
  for (const width of [1440, 390, 320]) await check(width);
} finally {
  await browser.close();
}
