// Only run with the disposable workspace account created by auth-flow.browser.mjs.
import { signInFixture } from "./workspace-session.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const origin = "http://127.0.0.1:" + Number(process.argv[2]);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const button = (root, name) => root.getByRole("button", { name, exact: true });
let stage = 0;
try {
  for (const width of [1440, 390]) {
    const mobile = width < 760;
    const context = await browser.newContext({
      viewport: { width, height: mobile ? 844 : 960 },
      hasTouch: mobile,
      isMobile: mobile,
      serviceWorkers: "block",
    });
    await signInFixture(context, origin);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", () => errors.push(true));
    page.setDefaultTimeout(5500);
    let failSave = false,
      slow = false;
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || (url.pathname === "/api/build" && route.request().method() !== "GET"))
        return route.abort();
      if (url.pathname === "/api/studio") {
        const action = route.request().postDataJSON().action;
        if (failSave && action === "saveResource") {
          failSave = false;
          return route.fulfill({ status: 503, json: { error: "Test retry." } });
        }
        if (slow && action === "resources") await new Promise((r) => setTimeout(r, 650));
      }
      return route.continue();
    });
    const rail = page.locator("#workspace-sidebar");
    const dialog = page.locator("dialog[open]");
    const brief = page.locator("#brief");
    const open = async () => {
      if (mobile && !(await rail.evaluate((el) => el.classList.contains("mobile-open"))))
        await button(page, "Open sidebar").click();
    };
    const visit = async (name) => {
      await open();
      await button(rail, name).click();
    };
    const press = async (name) => button(dialog, name).click();
    const suffix = String(width);
    const overflow = async () =>
      assert(
        await page.evaluate(() =>
          [document.documentElement, ...document.querySelectorAll(".build, .sidebar-main, .bench-body")].every(
            (el) => el.scrollWidth <= el.clientWidth + 1,
          ),
        ),
      );
    stage = 1;
    await page.goto(origin + "/build");
    await brief.waitFor();
    assert.equal(await rail.locator(".rail-favorites").count(), 0);
    assert.equal(await page.locator(".projects-heading").count(), 0);
    assert.equal(await rail.locator(".rail-new, .project-search").count(), 0);
    assert.equal(await page.getByRole("searchbox").count(), 0);
    const layoutFits = () => page.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      const center = box => box.x + box.width / 2;
      const panel = rect(".workspace");
      const title = rect(".topbar .draft-title");
      const actions = rect(".top-actions");
      return Math.abs(center(title) - center(panel)) <= 1 &&
        Math.abs(center(rect(".build-composer")) - center(panel)) <= 1 &&
        (title.top >= actions.bottom || (title.right <= actions.left && title.left >= rect(".top-left").right));
    });
    assert(await layoutFits());
    const toggle = page.locator(".topbar .sidebar-toggle");
    if (mobile) {
      await toggle.press("Enter");
      await page.waitForFunction(() => document.activeElement?.matches(".rail-heading button"));
      // The close control receives focus while sliding in. Its tooltip would cover the first group.
      assert.equal(await page.locator(".workspace-control-tooltip:visible").count(), 0);
      await page.keyboard.press("Tab");
      assert(await rail.evaluate(el => el.contains(document.activeElement)));
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => document.activeElement?.matches(".topbar .sidebar-toggle"));
    } else {
      const toggleAndSettle = async () => {
        await toggle.click();
        await page.locator(".shell").evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
        assert(await layoutFits());
      };
      await toggleAndSettle();
      await page.reload();
      await brief.waitFor();
      assert.equal(await toggle.getAttribute("aria-expanded"), "false");
      assert.equal(await page.getByRole("searchbox").count(), 0);
      await toggleAndSettle();
      await page.setViewportSize({ width: 820, height: 920 });
      assert(await layoutFits());
      await page.setViewportSize({ width, height: 960 });
    }
    await brief.fill("Design a shop");
    await open();
    await rail.getByText("Creative tools", { exact: true }).waitFor();
    await overflow();
    stage = 2;
    await visit("Saved prompts");
    await press("New prompt");
    await dialog.getByLabel("Name", { exact: true }).fill("Greeting " + suffix);
    await dialog.locator("textarea").fill("Add a welcome banner.");
    failSave = true;
    await press("Save prompt");
    await dialog.getByText("Test retry.").waitFor();
    assert.equal(await dialog.locator("textarea").inputValue(), "Add a welcome banner.");
    await press("Save prompt");
    await dialog.getByText("Greeting " + suffix, { exact: true }).waitFor();
    await dialog
      .locator("article")
      .filter({ hasText: "Greeting " + suffix })
      .getByText("Add to brief")
      .click();
    assert.equal(await brief.inputValue(), "Design a shop\n\nAdd a welcome banner.");
    stage = 3;
    await visit("Asset library");
    await button(dialog, "Upload file").waitFor();
    const png = await page.evaluate(() => document.createElement("canvas").toDataURL().split(",")[1]);
    await dialog
      .locator("input[type=file]")
      .setInputFiles({
        name: "Logo" + suffix + ".png",
        mimeType: "image/png",
        buffer: Buffer.from(png, "base64"),
      });
    await dialog.getByLabel("Folder", { exact: true }).fill("Logos");
    await press("Save asset");
    await press("Favorite Logo" + suffix + ".png");
    await dialog.getByText("Added to favourites.").waitFor();
    await overflow();
    await press("Close");
    stage = 4;
    await visit("Brand kit");
    await press("New brand kit");
    await dialog.getByLabel("Business name").fill("Sample " + suffix);
    await dialog.getByLabel("Primary colour").fill("#123456");
    await dialog.getByLabel("Typography").fill("Inter");
    await dialog.getByRole("combobox", { name: "Logo from Asset library" }).click();
    await page.getByRole("option", { name: "Logo" + suffix + ".png" }).click();
    await overflow();
    await press("Save brand kit");
    await dialog
      .locator("article")
      .filter({ hasText: "Sample " + suffix })
      .getByText("Use brand kit")
      .click();
    await page.locator(".ub-ref-options button").first().waitFor();
    assert.match(await brief.inputValue(), /Typography: Inter/);
    assert.match(await brief.inputValue(), /#123456/);
    assert.match(await brief.inputValue(), /Design a shop/);
    stage = 5;
    await visit("Templates");
    await dialog.getByLabel("Search templates").fill("portfolio");
    await dialog.locator("textarea").fill("Include a work gallery.");
    await overflow();
    await press("Use template");
    assert.match(await brief.inputValue(), /Include a work gallery/);
    assert.match(await brief.inputValue(), /Design a shop/);
    await visit("My projects");
    const create = button(page.locator("main.build"), "New project");
    await create.press("Enter");
    await press("Start with a template");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.activeElement?.matches(".shelf-actions .new-project"));
    await create.click();
    await press("Start with a template");
    await dialog.locator("textarea").fill("Only this new brief.");
    await press("Use template");
    assert.equal(await brief.inputValue(), "Only this new brief.");
    assert.equal(await page.locator(".ub-ref-options button").count(), 0);
    stage = 6;
    await visit("Shared projects");
    await dialog.getByText("Use Team", { exact: false }).waitFor();
    await press("Close shared projects");
    await visit("My projects");
    await button(page.locator("main.build"), "New project").click();
    await press("Start from scratch");
    await page.waitForFunction(() => document.querySelector("#brief")?.value === "");
    await brief.fill("Create a photography portfolio for Luma Studio. Add a gallery.");
    const title = page.locator(".draft-title button");
    assert.equal(await title.innerText(), "Luma Studio");
    await title.click();
    const nameInput = page.locator(".draft-title input");
    await nameInput.fill("Ignored change");
    await nameInput.press("Escape");
    assert.equal(await title.innerText(), "Luma Studio");
    await title.click();
    await nameInput.fill("Client site");
    await nameInput.press("Enter");
    const before = (await brief.boundingBox()).y;
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith("usebydev.unsaved-brief.v2.")) {
          Storage.prototype.setItem = original;
          throw new DOMException("Simulated full storage", "QuotaExceededError");
        }
        return original.call(this, key, value);
      };
    });
    await brief.fill("A different draft");
    await button(page, "Retry").waitFor();
    assert(await brief.evaluate(el => el === document.activeElement));
    assert.equal((await brief.boundingBox()).y, before);
    await button(page, "Retry").click();
    await page.getByText("Saved on this device", {exact: true}).waitFor();
    assert.equal(await brief.inputValue(), "A different draft");
    await page.waitForFunction(() =>
      Object.keys(localStorage).some((k) => k.startsWith("usebydev.unsaved-brief.v2.")),
    );
    await page.evaluate(() => {
      const prefix = "usebydev.unsaved-brief.v2.";
      const key = Object.keys(localStorage)
        .find((k) => k.startsWith(prefix))
        .slice(prefix.length);
      if (!key.startsWith("usebydev.projects.v2.account.")) throw Error();
      localStorage.setItem(
        key,
        JSON.stringify([
          {
            id: "sample",
            name: "Sample site",
            prompt: "Example",
            target: "web",
            publishedSite: "a".repeat(32),
            websiteCode: [
              { path: "index.html", text: "<!doctype html><html><body><h1>Sample site</h1></body></html>" },
              { path: "styles.css", text: "h1{color:blue}" },
            ],
          },
          { id: "sample2", name: "Second site", prompt: "Example", target: "ios", folder: "Mobile" },
        ]),
      );
    });
    await page.reload();
    await brief.waitFor();
    assert.equal(await brief.inputValue(), "A different draft");
    assert.equal(await title.innerText(), "Client site");
    stage = 7;
    const main = page.locator("main.build");
    const search = main.getByRole("searchbox", { name: "Search projects" });
    const recent = main.locator(".recent-projects");
    assert.equal(await recent.getByRole("link").count(), 2);
    assert.equal(await recent.getByRole("link", { name: "Open Sample site" }).getAttribute("href"), "/projects/sample");
    await button(recent, "View all").click();
    await search.waitFor();
    const oneRing = async field => {
      // A pending navigation frame must not steal focus from a fast click or shortcut.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
      assert(await field.evaluate(el => {
        const ring = node => getComputedStyle(node).outlineStyle !== "none" &&
          parseFloat(getComputedStyle(node).outlineWidth) > 0;
        return el === document.activeElement && ring(el) && !ring(el.parentElement);
      }));
    };
    const tap = el => mobile ? el.tap() : el.click();
    assert.equal(await rail.locator("kbd").count(), 0);
    assert.doesNotMatch(await rail.innerText(), /⌘|Ctrl\s*\+?\s*K/i);
    await tap(search);
    await oneRing(search);
    await page.keyboard.type("site");
    assert.equal(await search.inputValue(), "site");
    const result = main.locator(".ub-library .card-content");
    assert.equal(await result.count(), 2);
    await search.fill("ios");
    await search.fill("website published");
    assert.equal(await result.count(), 1);
    assert.match(await result.innerText(), /Sample site/);
    assert.equal(await result.getAttribute("href"), "/projects/sample");
    assert.equal(page.url(), origin + "/build");
    await overflow();
    await search.press("Escape");
    await oneRing(search);
    assert.equal(await search.inputValue(), "");
    await search.fill("unmatched search");
    await main.getByText("No matching projects.").waitFor();
    await tap(button(main, "Clear search"));
    await oneRing(search);
    await visit("Build");
    await brief.waitFor();
    assert.equal(await brief.inputValue(), "A different draft");
    await page.keyboard.press("Control+k");
    await search.waitFor();
    await oneRing(search);
    const folder = page.getByRole("combobox", { name: "Project folder" });
    const filters = page.locator(".filter-toggle");
    const selectFolder = async name => {
      if (mobile) await tap(filters);
      await tap(folder);
      await tap(page.getByRole("option", { name, exact: true }));
      if (name === "New folder") return;
      assert.equal(await folder.innerText(), name);
      if (mobile) await tap(button(dialog, "Show 1 project"));
    };
    if (mobile) {
      await tap(filters);
      await tap(dialog.getByRole("button", {name: /^Draft/}));
      await page.keyboard.press("Escape");
      await dialog.waitFor({state:"hidden"});
      assert.equal(await page.locator(".project-count").innerText(), "2");
      await tap(filters);
      await tap(dialog.getByRole("button", {name: /^Published/}));
      await tap(button(dialog, "Show 1 project"));
    } else {
      await tap(page.getByRole("combobox", {name:"Project status"}));
      await tap(page.getByRole("option", {name:"Published",exact:true}));
    }
    await page.locator(".project-count").filter({hasText:"1"}).waitFor();
    assert.equal(await page.locator(".project-status").innerText(),"Published");
    if (mobile) {
      await tap(filters);
      await tap(button(dialog, "Reset"));
      await tap(button(dialog, "Show 2 projects"));
    } else {
      await tap(page.getByRole("combobox", {name:"Project status"}));
      await tap(page.getByRole("option", {name:"All statuses",exact:true}));
    }
    await selectFolder("Mobile");
    const sort = page.getByRole("combobox", { name: "Sort projects" });
    await tap(sort);
    await tap(page.getByRole("option", { name: "Name A–Z", exact: true }));
    assert.equal(await sort.innerText(), "Name A–Z");
    await tap(search);
    await search.fill("published");
    assert.equal(await result.count(), 0);
    assert.equal(await page.locator(".ub-library .project-card").count(), 0);
    await tap(button(main, "Search all folders"));
    await oneRing(search);
    assert.equal(await search.inputValue(), "published");
    assert.equal(await result.count(), 1);
    assert.equal(await page.locator(".ub-library .project-card").count(), 1);
    assert.equal(await page.locator(".project-count").innerText(), "1");
    await search.press("Escape");
    await visit("My projects");
    const visibleSearch = page.getByRole("searchbox");
    assert.equal(await visibleSearch.count(), 1);
    if (mobile) await tap(visibleSearch);
    else await page.keyboard.press("Meta+k");
    await oneRing(visibleSearch);
    await visibleSearch.fill("ios");
    await visibleSearch.fill("website published");
    assert.equal(await page.locator(".ub-library .project-card").count(), 1);
    if (!mobile) {
      await button(page, "Close sidebar").click();
      await page.keyboard.press("Control+k");
      await oneRing(visibleSearch);
      assert.equal(await visibleSearch.inputValue(), "website published");
      await button(page, "Open sidebar").click();
    }
    await visibleSearch.fill("");
    const cards = page.locator(".ub-library");
    await button(page, "List view").click();
    const action = async (project, label) => {
      await tap(button(cards, "Actions for " + project));
      await tap(button(cards.locator(".project-actions"), label));
    };
    await action("Sample site", "Quick preview");
    await dialog.getByRole("link", { name: "Open project" }).waitFor();
    await page.keyboard.press("Escape");
    assert(await button(cards, "Actions for Sample site").evaluate(el => document.activeElement === el));
    await action("Sample site", "Rename");
    await dialog.getByLabel("Project name").fill("Studio");
    await press("Save");
    if (mobile) {
      await selectFolder("New folder");
    } else await button(main, "New folder").click();
    const folderName = dialog.getByLabel("Folder name");
    await folderName.fill("mobile");
    await press("Create folder");
    await dialog.getByText("This folder already exists.").waitFor();
    await folderName.fill("Client");
    await page.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.endsWith(".library-folders")) {
          Storage.prototype.setItem = set;
          throw new DOMException("Test storage limit", "QuotaExceededError");
        }
        return set.call(this, key, value);
      };
    });
    await press("Create folder");
    await dialog.getByText("Could not save. Check browser storage and try again.").waitFor();
    assert.equal(await folderName.inputValue(), "Client");
    await press("Create folder");
    await action("Studio", "Move to folder");
    await press("Client");
    await button(cards, "Favorite Studio").click();
    await visit("View all favorites");
    assert.equal(await cards.locator("article").count(), 1);
    assert.equal(await cards.locator(".project-status").innerText(), "Unpublished edits");
    await button(cards, "Favorite Studio").click();
    assert.equal(await rail.locator(".rail-favorites").count(), 0);
    assert.equal(await cards.locator("article").count(), 0);
    await button(main, "All projects").click();
    await button(cards, "Favorite Studio").click();
    await button(main, "Favorites").click();
    await action("Studio", "Duplicate");
    await press("Save");
    await visit("Published websites");
    assert.equal(await cards.locator("article").count(), 1);
    await cards.getByText("View website").waitFor();
    await overflow();
    stage = 8;
    await visit("My projects");
    await action("Studio (copy)", "Move to Trash");
    await tap(button(page.locator(".project-undo"), "Undo"));
    await button(cards, "Actions for Studio (copy)").waitFor();
    await action("Studio (copy)", "Move to Trash");
    await visit("Trash");
    await button(cards, "Restore").click();
    await visit("My projects");
    await action("Studio (copy)", "Move to Trash");
    await visit("Trash");
    await button(cards, "Delete permanently Studio (copy)").click();
    await press("Cancel");
    await button(cards, "Delete permanently Studio (copy)").click();
    await press("Confirm deletion");
    assert.equal(await cards.locator("article").count(), 0);
    await visit("Build");
    assert.equal(await brief.inputValue(), "A different draft");
    await page.reload();
    await brief.waitFor();
    await rail.locator(".rail-favorites a").waitFor({ state: "attached" });
    assert.equal(await rail.locator(".rail-favorites a").getAttribute("href"), "/projects/sample");
    assert.equal(await recent.getByRole("link").count(), 2);
    await tap(button(main, "View all"));
    assert.equal(await cards.getAttribute("data-list"), "true");
    await selectFolder("Client");
    assert.equal(await cards.locator("article").count(), 1);
    await visit("Build");
    assert.equal(await brief.inputValue(), "A different draft");
    stage = 9;
    slow = true;
    await visit("Saved prompts");
    await press("Close");
    slow = false;
    await visit("Asset library");
    await page.waitForTimeout(800);
    await dialog.getByText("Logo" + suffix + ".png", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await overflow();
    await visit("Help Centre");
    await page.waitForURL("**/settings/support");
    await page.goBack();
    await brief.waitFor();
    assert.equal(await brief.inputValue(), "A different draft");
    stage = 10;
    await tap(main.getByRole("link", { name: "Open Studio", exact: true }));
    if (mobile) await button(page.locator(".project-pane-switch"), "Workspace").click();
    await button(page, "Media").click();
    const media = page.locator(".media-panel");
    await button(media, "Asset library").click();
    await dialog
      .locator("article")
      .filter({ hasText: "Logo" + suffix + ".png" })
      .getByText("Use in project")
      .click();
    stage = 11;
    await media
      .locator(".media-grid button")
      .filter({ hasText: "Logo" + suffix })
      .first()
      .click();
    await button(media, "Save to Asset library").click();
    await dialog.getByLabel("Name", { exact: true }).fill("Saved artwork " + suffix);
    await press("Save asset");
    await dialog.waitFor({ state: "hidden" });
    await media.getByText("Saved to your asset library.").waitFor();
    assert.equal(errors.length, 0);
    await context.close();
  }
} catch {
  console.error("UBDCHECK " + stage);
  throw new Error("Workspace library check failed.");
} finally {
  await browser.close();
}
