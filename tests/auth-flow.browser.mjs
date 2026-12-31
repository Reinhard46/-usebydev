// Run after next build, with Chrome and playwright-core available.
// No real accounts or mail. All secrets and messages stay in this isolated process.
import { readiness } from "./auth-readiness.mjs";
import { createOTP } from "@better-auth/utils/otp";
import { base32 } from "@better-auth/utils/base32";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const require = createRequire(import.meta.url);
const temp = mkdtempSync(join(tmpdir(), "usebydev-auth-check-"));
let database = join(temp, "desktop.db");
const inbox = [];
const smtp = createServer(socket => {
  let buffer = "", message = null;
  socket.setEncoding("utf8");
  socket.on("error", () => {});
  socket.write("220 localhost ready\r\n");
  socket.on("data", data => {
    buffer += data;
    let n;
    while ((n = buffer.indexOf("\r\n")) >= 0) {
      const line = buffer.slice(0, n);
      buffer = buffer.slice(n + 2);
      if (message !== null) {
        if (line !== ".") { message += line + "\r\n"; continue; }
        let body = message.slice(message.indexOf("\r\n\r\n") + 4);
        if (/transfer-encoding: base64/i.test(message)) body = Buffer.from(body, "base64").toString();
        else if (/transfer-encoding: quoted-printable/i.test(message)) body = body.replace(/=\r\n/g, "").replace(/=([a-f0-9]{2})/gi, (_, h) => String.fromCharCode(parseInt(h,16)));
        inbox.push(body);
        message = null;
      } else if (line === "DATA") {
        message = "";
        socket.write("354 Send mail\r\n");
        continue;
      } else if (line === "QUIT") { socket.end("221 Bye\r\n"); return; }
      socket.write("250 OK\r\n");
    }
  });
});
async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}
let step = "startup", browser, child, db, origin;
function check(value) { if (!value) throw new Error(); }
function mark(next) { step = next; }
const fresh = () => randomBytes(32).toString("hex");
async function start(google = false, mail = true) {
  const probe = createServer();
  const port = await listen(probe);
  await new Promise(resolve => probe.close(resolve));
  origin = "http://127.0.0.1:" + port;
  child = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(port)], {
    stdio: "ignore", env: {
      PATH: process.env.PATH, HOME: temp, TMPDIR: temp, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1",
      USEBYDEV_AUTH_URL: origin, USEBYDEV_AUTH_SECRET: fresh(), USEBYDEV_AUTH_DATABASE: database,
      USEBYDEV_SMTP_URL: mail ? "smtp://127.0.0.1:" + smtp.address().port : "", USEBYDEV_AUTH_FROM: "test@example.invalid",
      USEBYDEV_STRIPE_TEST_PRICE: "price_testonly", USEBYDEV_GOOGLE_CLIENT_ID: "", USEBYDEV_GOOGLE_CLIENT_SECRET: "",
      ...(google ? { USEBYDEV_GOOGLE_CLIENT_ID: fresh(), USEBYDEV_GOOGLE_CLIENT_SECRET: fresh() } : {}),
    },
  });
  for (let i = 0; i < 100; i++) {
    if (child.exitCode != null) throw new Error();
    const res = await fetch(origin + "/api/auth/availability").catch(() => null);
    if (res) {
      const state = await res.json();
      check(res.ok && state.configured && state.mail === mail && state.google === google);
      return;
    }
    await delay(100);
  }
  throw new Error();
}
async function stop() {
  if (child && child.exitCode == null && child.signalCode == null) {
    const pending = once(child, "exit");
    child.kill("SIGTERM");
    await pending;
  }
}
async function mailSince(index, expression) {
  for (let i=0; i<100; i++) {
    for (const body of inbox.slice(index)) {
      const found = expression.exec(body);
      if (found) return found[0];
    }
    await delay(50);
  }
  throw new Error();
}
async function fixture(width) {
  const context = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 900 }, hasTouch: width < 500 });
  await context.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  return { context, page };
}
async function request(context, path, body, headers = {}) {
  return context.request.fetch(origin + path, {
    method: body ? "POST" : "GET", maxRedirects: 0,
    headers: { origin, ...headers }, data: body,
  });
}
async function field(page, name, value) {
  await page.locator('form input[name="' + name + '"]').fill(value);
}
async function submit(page) {
  const button = page.locator('.auth-form button[type="submit"]');
  await button.click();
}
async function accountResponseChecks(get) {
  mark("account response headers");
  for (const path of ["/login?next=/build", "/reset-password", "/projects/local","/build","/api/auth/get-session"]) {
    const response = await get(path);
    const h = response.headers();
    check(response.ok() && h["x-content-type-options"] === "nosniff");
    check(h["content-security-policy"]?.includes("frame-ancestors 'self'"));
    check(h["referrer-policy"] === "same-origin");
    if (path !== "/reset-password") check(h["cache-control"]?.includes("no-store"));
  }
  mark("invalid and oversized input");
  const endpoint = origin + "/api/auth/sign-in/email";
  const headers = {origin, "content-type": "application/json"};
  const malformed = await fetch(endpoint,{method:"POST",headers,body:"["});
  check(malformed.status === 400);
  const large = JSON.stringify({name: "x".repeat(17 * 1024)});
  check((await fetch(endpoint,{method:"POST",headers,body:large})).status === 413);
  async function* chunks() {
    yield large.slice(0,8192);
    yield large.slice(8192);
  }
  const streamed = await fetch(endpoint,{method:"POST",headers,body:chunks(),duplex:"half"});
  check(streamed.status === 413);
  console.log("Account headers and input bounds passed");
}

async function checkIsolation(first, user, email, password) {
  const { context: other } = await fixture(390);
  const { context: device } = await fixture(1280);
  try {
    mark("second account");
    const start = inbox.length;
    const credentials = {email: "other@example.invalid", password: fresh()};
    check((await request(other, "/api/auth/sign-up/email", {name: "Other Member", ...credentials})).ok());
    const otp = await mailSince(start, /\b\d{6}\b/);
    check((await request(other, "/api/auth/email-otp/verify-email", {email: credentials.email, otp})).ok());
    check((await request(other, "/api/auth/sign-in/email", credentials)).ok());
    const second = await (await request(other, "/api/auth/get-session")).json();
    check(second.user.id && second.user.id !== user.id);
    const headers = id => ({ "x-workspace-account": encodeURIComponent(id) });
    const studio = (ctx, id, body) => request(ctx, "/api/studio", body, headers(id));
    const id = "example-project";
    const project = {id, name: "Workspace test", prompt: "Contact page", target: "web"};
    const write = (draft,version = 0) => ({action: "backup", data: {project,draft}, version});
    const read = {action: "download", id, version: 1};
    mark("private backups");
    check((await studio(first, user.id, write("first draft"))).ok());
    check((await studio(other, second.user.id, read)).status() === 404);
    check((await studio(other, user.id, read)).status() === 403);
    const overview = await (await studio(other, second.user.id, {action: "overview"})).json();
    check(overview.backups.length === 0 && overview.admin === false);
    mark("independent versions");
    check((await studio(other, second.user.id, write("other draft"))).ok());
    check((await studio(first, user.id, write("conflicting draft"))).status() === 409);
    check((await (await studio(first, user.id, read)).json()).draft === "first draft");
    check((await (await studio(other, second.user.id, read)).json()).draft === "other draft");
    mark("admin and account boundaries");
    check((await studio(other, second.user.id, {action: "admin"})).status() === 403);
    check((await request(other, "/api/admin/connections", {action: "status"}, headers(second.user.id))).status() === 403);
    check((await request(other, "/api/admin/deployments")).status() === 403);
    check((await request(other, "/api/build", {}, {"x-build-account": encodeURIComponent(user.id)})).status() === 403);
    check((await request(other, "/api/billing", undefined, {"x-build-account": encodeURIComponent(second.user.id)})).status() === 403);
    mark("sign out other devices");
    check((await request(device,"/api/auth/sign-in/email",{email,password})).ok());
    check((await request(device,"/build")).ok());
    const current = await (await request(first,"/api/auth/get-session")).json();
    check((await request(first,"/api/auth/workspace-sessions/revoke-others",{},{"x-workspace-session":current.session.id})).ok());
    check((await request(device,"/build")).status() === 307);
    check((await request(first,"/build")).ok() && (await request(other,"/build")).ok());
    console.log("Project isolation and device revocation passed");
  } finally {
    await other.close();
    await device.close();
  }
}

async function homepage(page) {
  mark("home entry links");
  const brief = page.getByLabel("Describe your website or app");
  for (const path of ["/login", "/build"]) {
    await page.goto(origin + path);
    await brief.waitFor();
    check(page.url() === origin + "/");
  }
  await page.goto(origin + "/login?next=/settings/security");
  await page.getByRole("heading", { name: "Sign in", exact: true }).waitFor();
  await page.getByRole("link", { name: /usebydev\.com Home/i }).click();
  await brief.waitFor();
  check(page.url() === origin + "/");
  mark("home draft and navigation");
  const prompt = "An afternoon pottery class";
  await brief.fill(prompt);
  await page.reload();
  await page.waitForFunction(text => document.querySelector("textarea")?.value === text, prompt);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  const open = page.getByRole("button", { name: "Build", exact: true });
  const modal = page.getByRole("dialog");
  mark("home account availability retry");
  await page.route("**/api/auth/availability", route => route.fulfill({ status: 503 }), { times: 1 });
  await open.click();
  await modal.getByRole("button", { name: "Retry" }).click();
  await modal.locator('input[name="email"]:enabled').waitFor();
  await modal.getByRole("button", { name: "Create account" }).click();
  await modal.getByRole("button", { name: "Back to sign in" }).click();
  await page.keyboard.press("Escape");
  await modal.waitFor({ state: "detached" });
  check(await open.evaluate(button => button === document.activeElement));
  check(await brief.inputValue() === prompt);
  mark("home carousel and project expansion");
  const projects = page.locator("#projects");
  const track = projects.locator("[data-track]");
  const pause = projects.getByRole("button", { name: "Pause scrolling" });
  const play = projects.getByRole("button", { name: "Play scrolling" });
  await pause.click();
  await play.waitFor();
  const locationOfCards = () => track.locator("button").evaluateAll(cards => cards.map(card => card.style.transform).join("|"));
  const selectable = track.locator('button:not([hidden]):not([tabindex="-1"])');
  const stopped = await locationOfCards();
  await delay(150);
  check(stopped === await locationOfCards());
  if (page.viewportSize().width <= 579) {
    mark("home project touch swipe");
    await track.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const box = await track.boundingBox();
    const finger = await page.context().newCDPSession(page);
    const touch = (type, fraction) => finger.send("Input.dispatchTouchEvent", {
      type, touchPoints: fraction === undefined ? [] : [{ x: box.x + box.width * fraction, y: box.y + box.height / 3 }],
    });
    const name = await selectable.first().getAttribute("data-title");
    const moving = track.locator(`button[data-title="${name}"]`);
    const start = (await moving.boundingBox()).x;
    await touch("touchStart", .8);
    for (let i = 1; i <= 6; i++) await touch("touchMove", .8 - .05 * i);
    check((await moving.boundingBox()).x < start - box.width * .12);
    await touch("touchMove", .15);
    await touch("touchEnd");
    await finger.detach();
    await page.waitForFunction(() => !document.querySelector("[data-track][data-dragging]"));
    check(!await modal.isVisible());
  }
  mark("home project preview");
  await projects.getByRole("button", { name: "Next project" }).click();
  await projects.getByRole("button", { name: "Previous project" }).click();
  await selectable.first().click();
  await modal.getByRole("button", { name: "Use this project" }).waitFor();
  check(await modal.locator("input").count() === 0);
  await page.keyboard.press("Escape");
  await modal.waitFor({ state: "detached" });
  check(await play.isVisible() && await brief.inputValue() === prompt);
  await projects.getByRole("button", { name: "View all" }).click();
  check(await projects.getByRole("button", { name: /^Preview / }).count() === 6);
  check(await page.getByRole("searchbox").count() === 0);
  await projects.getByRole("button", { name: /Preview Rally/ }).click();
  await modal.getByRole("heading", { name: "Rally" }).waitFor();
  await modal.getByRole("button", { name: "Use this project" }).click();
  await modal.getByRole("button", { name: "Close dialog" }).click();
  await modal.waitFor({ state: "detached" });
  await projects.getByRole("button", { name: "Show less" }).click();
  await play.click();
  await pause.waitFor();
  const before = await locationOfCards();
  await delay(400);
  check(before !== await locationOfCards());
  check(await brief.inputValue() === prompt);
  check(await page.locator("#templates button[aria-pressed]").count() === 8);

  mark("home footer navigation");
  const footer = page.getByRole("contentinfo");
  const mobile = page.viewportSize().width <= 800;
  check(await footer.getByRole("link", { name: "Terms of Service" }).isVisible());
  check(await footer.getByRole("link", { name: "Privacy Policy" }).isVisible());
  if (mobile) await footer.getByRole("button", { name: "Product", exact: true }).click();
  const pricing = footer.getByRole("button", { name: "Pricing" });
  await pricing.click();
  await modal.getByRole("heading", { name: "Free", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await modal.waitFor({ state: "detached" });
  check(await pricing.evaluate(button => button === document.activeElement));
  const answer = page.locator("#faq details").first();
  check(await answer.evaluate(item => item.open) === !mobile);
  await answer.locator("summary").click();
  check(await answer.evaluate(item => item.open) === mobile);

  mark("home support topic selection");
  const activate = item => mobile ? item.tap() : item.click();
  await activate(page.locator("#faq").getByRole("button", { name: "Contact support" }));
  const topic = modal.getByRole("combobox", { name: "Topic" });
  await activate(topic);
  await activate(modal.getByRole("option", { name: "Privacy question" }));
  check(await topic.innerText() === "Privacy question");
  check(await modal.locator('input[name="topic"]').inputValue() === "privacy");
  await activate(modal.getByRole("button", { name: "Close dialog" }));
  await modal.waitFor({ state: "detached" });

  mark("home return to draft");
  await page.getByRole("button", { name: "Describe your idea" }).click();
  await page.waitForFunction(() => {
    const field = document.querySelector("textarea");
    return field === document.activeElement && field.getBoundingClientRect().top >= 0 &&
      field.getBoundingClientRect().bottom < window.innerHeight;
  });
  check(await brief.inputValue() === prompt && !await modal.isVisible());
  mark("home template selection and project cancellation before navigation");
  await page.getByRole("button", { name: "Online store" }).click();
  check(await page.locator("#template-idea").isVisible() && !await modal.isVisible());
  await projects.getByRole("button", { name: "View all" }).click();
  await projects.getByRole("button", { name: /Preview Forma/ }).click();
  await modal.getByRole("button", { name: "Use this project" }).click();
  // Navigation can start before the browser delivers the dialog's queued close event.
  check(await modal.getByRole("button", { name: "Close dialog" }).evaluate((button, text) => {
    const draft = () => JSON.parse(sessionStorage.getItem("usebydev.home-draft") || "null");
    const selected = draft();
    button.click();
    const cancelled = draft();
    return Boolean(selected?.starter) && selected.target === "web" &&
      cancelled?.prompt === text && !cancelled.starter && !cancelled.target;
  }, prompt));
  await modal.waitFor({ state: "detached" });
  check(await brief.inputValue() === prompt);
}

async function flow(width) {
  const { context, page } = await fixture(width);
  const email = "person-" + width + "@example.invalid";
  const password = fresh(), replacement = fresh();
  const get = path => request(context, path);
  const post = (path, body) => request(context, "/api/auth/" + path, body);
  mark("anonymous private pages");
  for (const path of ["/settings/security", "/projects/local", "/projects/local/preview", "/admin", "/change-email"]) {
    const res = await get(path);
    const login = new URL(res.headers().location, origin);
    check(res.status() === 307 && login.pathname === "/login" && login.searchParams.get("next") === path);
  }
  mark("public pages");
  check((await get("/")).ok());
  check((await get("/login?next=/build")).ok() && (await get("/register")).ok());
  check((await get("/share/email")).ok());
  mark("anonymous APIs");
  for (const path of ["/api/admin/projects","/api/build","/api/published","/api/github/repositories"]) {
    const res = await get(path);
    check([401,403].includes(res.status()));
  }
  for (const path of ["/api/studio", "/api/build", "/api/published", "/api/github/push", "/api/admin/connections", "/api/billing"]) {
    check([401,403].includes((await request(context, path, {})).status()));
  }
  await homepage(page);
  mark("registration");
  await page.goto(origin + "/register?next=https%3A%2F%2Fexample.invalid");
  check(!await page.getByText("Continue with Google").count());
  const first = inbox.length;
  await field(page,"name","Test Member");
  await field(page,"email",email);
  await field(page,"password",password);
  await field(page,"confirm",password);
  await submit(page);
  await page.waitForURL("**/verify-email");
  mark("verification mail");
  const otp = await mailSince(first, /\b\d{6}\b/);
  const user = db.prepare('SELECT id, platformRole, emailVerified FROM "user" WHERE email = ?').get(email);
  check(user?.platformRole === "member" && !user.emailVerified);
  check(db.prepare('SELECT password FROM account WHERE userId = ?').get(user.id).password !== password);
  mark("unverified access blocked");
  check(!(await post("sign-in/email", {email,password})).ok());
  check((await get("/build")).status() === 307);
  mark("verify and sign in");
  await field(page,"code",otp);
  await submit(page);
  await page.waitForURL("**/login?verified=1");
  await field(page,"password",password);
  await submit(page);
  await page.waitForURL("**/build");
  await page.reload();
  check(new URL(page.url()).pathname === "/build");
  mark("home draft in verified workspace");
  await page.waitForFunction(() => document.querySelector("#brief")?.value === "An afternoon pottery class");
  const root = await get("/");
  check(root.status() === 307 && new URL(root.headers().location, origin).pathname === "/build");
  mark("verified editor and roles");
  check((await get("/projects/local")).ok());
  check((await get("/settings/profile")).ok());
  check((await get("/admin")).status() === 404);
  check((await get("/api/admin/projects")).status() === 403);
  check((await get("/api/published")).status() === 403);
  check((await context.cookies()).some(c => c.httpOnly && c.sameSite === "Lax" && c.name.includes("session_token")));
  const session = await (await get("/api/auth/get-session")).json();
  check(session.user.id === user.id && !session.session.token);
  await post("update-user", {platformRole: "platform-owner"});
  check((await get("/admin")).status() === 404);
  if (width === 1280) await checkIsolation(context, user, email, password);
  if (width === 1280) await accountResponseChecks(get);
  mark("owner role changes");
  const connections = () => request(context,"/api/admin/connections",{action:"status"},{"x-workspace-account":encodeURIComponent(user.id)});
  const setRole = db.prepare('UPDATE "user" SET platformRole=? WHERE id=?');
  setRole.run("platform-owner",user.id);
  check((await get("/admin")).ok());
  check((await get("/api/admin/projects")).ok());
  check((await connections()).ok());
  setRole.run("member",user.id);
  check((await connections()).status() === 403);
  check((await get("/api/admin/projects")).status() === 403);
  mark("verification loss");
  const verified = db.prepare('UPDATE "user" SET emailVerified = ? WHERE id = ?');
  verified.run(0, user.id);
  check((await get("/build")).status() === 307 && (await get("/api/github/repositories")).status() === 401);
  verified.run(1, user.id);
  check((await get("/build")).ok());
  mark("recovery link");
  const recovery = await fixture(width);
  const resetPage = recovery.page;
  const startMail = inbox.length;
  await resetPage.goto(origin + "/forgot-password");
  await field(resetPage,"email",email);
  await submit(resetPage);
  await resetPage.getByText(/If an account matches/).waitFor();
  const link = await mailSince(startMail,/http:\/\/127\.0\.0\.1:\d+\/reset-password#reset=[a-zA-Z0-9_-]+/);
  const key = new URL(link).hash.slice(7);
  check(!db.prepare("SELECT 1 FROM verification WHERE identifier=?").get("reset-password:" + key));
  mark("reset form");
  await resetPage.goto(link);
  await resetPage.waitForFunction(() => !location.hash && !document.querySelector('input[name="code"]'));
  await field(resetPage,"password",replacement);
  await field(resetPage,"confirm",replacement);
  await submit(resetPage);
  await resetPage.waitForURL("**/login?reset=done");
  mark("reset notification");
  await mailSince(startMail+1,/password/i);
  mark("revocation and one-time use");
  check((await get("/build")).status() === 307);
  check(!(await post("reset-password",{token:key,newPassword:fresh()})).ok());
  check(!(await post("sign-in/email",{email,password})).ok());
  mark("login redirect and sign out");
  await resetPage.goto(origin + "/projects/local");
  await field(resetPage,"email",email);
  await field(resetPage,"password",replacement);
  await submit(resetPage);
  await resetPage.waitForURL("**/projects/local");
  if (width === 1280 && process.argv.includes("--workspace")) await workspaceChecks(recovery.context);
  mark("sign out by browser form");
  // Use a native form submission as in the profile menu, including browser Origin handling.
  await resetPage.goto(origin + "/build");
  const logout = resetPage.waitForResponse(res => res.url() === origin + "/api/auth/sign-out");
  await resetPage.evaluate(() => {
    const form = document.createElement("form");
    form.action = "/api/auth/sign-out";
    form.method = "post";
    document.body.append(form);
    form.submit();
  });
  check((await logout).status() === 303);
  await resetPage.getByText("You’re signed out.", { exact: true }).waitFor();
  check(resetPage.url() === origin + "/");
  await resetPage.getByLabel("Describe your website or app").waitFor();
  check((await request(recovery.context,"/build")).status() === 307);
  if (width === 390) await extraChecks(recovery, email);
  await recovery.context.close();
  await context.close();
  console.log(width < 500 ? "Mobile account flow passed" : "Desktop account flow passed");
}

async function extraChecks({context, page}, email) {
  const post = (path, body) => request(context, "/api/auth/" + path, body);
  const reset = {email};
  mark("origin validation");
  check((await request(context, "/api/auth/request-password-reset", reset, {origin:"https://example.invalid"})).status() === 403);
  mark("expired reset");
  const first = inbox.length;
  const known = await post("request-password-reset",reset);
  const link = await mailSince(first,/http:\/\/127\.0\.0\.1:\d+\/reset-password#reset=[a-zA-Z0-9_-]+/);
  const token = new URL(link).hash.slice(7);
  check(db.prepare("UPDATE verification SET expiresAt=?").run("2000-01-01T00:00:00.000Z").changes > 0);
  check((await post("reset-password",{token,newPassword:fresh()})).status() === 400);
  const unknown = await post("request-password-reset",{email:"missing@example.invalid"});
  check(known.ok() && known.status() === unknown.status() && (await known.text()) === (await unknown.text()));
  mark("recovery by email code");
  await page.goto(origin+"/forgot-password");
  await field(page,"email",email);
  await page.getByText("Use an email code instead").click();
  const startMail = inbox.length;
  await submit(page);
  await page.waitForURL("**/reset-password");
  const otp = await mailSince(startMail,/\b\d{6}\b/);
  const password = fresh();
  await field(page,"code",otp);
  await field(page,"password",password);
  await field(page,"confirm",password);
  await submit(page);
  await page.waitForURL("**/login?reset=done");
  console.log("Recovery code passed");
  mark("delayed login and retry");
  let sent = 0;
  await page.route("**/api/auth/sign-in/email",async route => {
    sent++;
    if (sent === 1) {
      await delay(500);
      await route.fulfill({status:503,json:{code:"SERVICE_UNAVAILABLE",message:"Unavailable"}});
    } else await route.continue();
  });
  await field(page,"email",email);
  await field(page,"password",password);
  await submit(page);
  check(await page.locator('.auth-form button[type="submit"]').isDisabled());
  await page.locator('.auth-form [role="alert"]').waitFor();
  check(sent===1 && (await page.locator('input[name="email"]').inputValue()) === email);
  await submit(page);
  await page.waitForURL("**/build");
  check(sent===2);
  console.log("Slow replies and retry passed");
  mark("enable second factor");
  const result = await post("two-factor/enable",{password});
  check(result.ok());
  const {totpURI, backupCodes} = await result.json();
  const secret = base32.decode(new URL(totpURI).searchParams.get("secret"));
  const code = await createOTP(secret).totp();
  check((await post("two-factor/verify-totp",{code})).ok());
  check((await post("sign-out",{})).ok());
  mark("challenge second factor");
  const login = await post("sign-in/email",{email,password});
  check(login.ok() && (await login.json()).twoFactorRedirect);
  check((await request(context,"/build")).status() === 307);
  check((await post("two-factor/verify-backup-code",{code:backupCodes[0]})).ok());
  check((await request(context,"/build")).ok());
  check((await post("sign-out",{})).ok());
  console.log("Two-factor challenge passed");
  mark("per address login limit");
  const attempt = {email:"limit@example.invalid",password:fresh()};
  for (let n=0; n<10; n++) {
    const res = await post("sign-in/email",attempt);
    check([401,429].includes(res.status()));
  }
  const throttled = await post("sign-in/email",{...attempt,email:attempt.email.toUpperCase()});
  check(throttled.status()===429 && Number(throttled.headers()["retry-after"]) > 0);
  console.log("Additional security checks passed");
}


async function workspaceChecks(context) {
  const args = process.argv;
  const { useWorkspaceSession } = await import("./workspace-session.mjs");
  useWorkspaceSession(context);
  try {
    for (const [name, mode] of [
      ["plans"], ["about"], ["build-library"], ["project-media"], ["build-tooltips"],
      ["build-mode","desktop"], ["build-mode","mobile"],
    ]) {
      mark("workspace " + name + " " + (mode || "both"));
      process.argv = [args[0],args[1],new URL(origin).port, mode];
      await import("./" + name + ".browser.mjs?" + (mode || "both"));
      check(!process.exitCode);
      console.log(step + " passed");
    }
  } finally {
    process.argv = args;
    useWorkspaceSession(undefined);
  }
}

async function checkGoogle() {
  mark("Google authorization redirect");
  const {context,page} = await fixture(1280);
  await page.goto(origin + "/login?next=/build");
  await page.getByText("Continue with Google").waitFor();
  const res = await request(context,"/api/auth/sign-in/social",{provider:"google",callbackURL:"/build", disableRedirect:true});
  const data = await res.json();
  const location = new URL(data.url);
  check(res.ok() && location.origin === "https://accounts.google.com" && location.searchParams.get("redirect_uri") === origin + "/api/auth/callback/google" && location.searchParams.has("state"));
  await context.close();
  console.log("Google redirect passed using isolated configuration");
}
try {
  await listen(smtp);
  await start();
  db = new DatabaseSync(database);
  browser = await require("playwright-core").chromium.launch({ channel: "chrome", headless: true });
  mark("release checks");
  check((await readiness(origin)).every(([,ok]) => ok));
  await flow(1280);
  // Each device scenario has its own IP rate-limit window and synthetic users.
  await stop();
  db.close();
  db = undefined;
  database = join(temp, "mobile.db");
  await start();
  db = new DatabaseSync(database);
  await flow(390);
  await stop();
  await start(true);
  await checkGoogle();
  await stop();
  mark("missing email service");
  await start(false, false);
  const failed = (await readiness(origin)).filter(([,ok]) => !ok);
  check(failed.length === 1 && failed[0][0] === "Account email configured");
  const {context, page} = await fixture(390);
  await page.goto(origin + "/register");
  await page.getByRole("status").filter({ hasText: "private preview" }).waitFor();
  check(await page.locator('.auth-form').count() === 0);
  for (const path of ["sign-up/email", "request-password-reset", "email-otp/request-password-reset"]) {
    check((await request(context, "/api/auth/" + path, {email:"test@example.invalid"})).status() === 503);
  }
  await page.goto(origin + "/login?next=/build");
  await page.locator('.auth-form button[type="submit"]:enabled').waitFor();
  await context.close();
  console.log("Email availability checks passed");
} catch {
  console.error("Account check failed at " + step);
  process.exitCode = 1;
} finally {
  await browser?.close();
  db?.close();
  await stop();
  smtp.close();
  rmSync(temp,{ recursive: true, force: true });
}
