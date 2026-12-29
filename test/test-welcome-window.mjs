// The welcome window (client/account/welcomeWindow.js): in the lobby, signed
// out, when the server offers sign-in. /api/auth/* answered here.
//
// 1. Shown, with Discord and GitHub; Discord focused; Escape and Tab keep it open and
//    the focus in it; a guest name of 18 at most; "Bob" joins and closes it.
// 2. The server down (503): the message, and "Continue without an account"
//    closes it.
// 3. No providers (a static site): no window.
// 4. A fight's page: no window.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";

const origin = process.env.TEST_ORIGIN;
const browser = await chromium.launch(browserOptions);
const json = (route, status, body) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

async function open(path, { providers = true, guest = 201 } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.stack));
  const posted = [];
  await page.route("**/api/auth/me", (route) => json(route, 200, { user: null }));
  await page.route("**/api/auth/providers", (route) => (providers ? json(route, 200, { providers: ["discord", "github"] }) : route.fulfill({ status: 404, body: "" })));
  await page.route("**/api/auth/guest", (route) => {
    posted.push(route.request().postDataJSON());
    return guest === 201
      ? json(route, 201, { user: { id: 5, username: "Guest-Bob", needs_display_name: false, providers: [], created_at: "2026-11-28T00:00:00Z", guest: true } })
      : json(route, guest, { error: "unavailable" });
  });
  await page.goto(origin + path);
  await page.locator(".loading-screen").waitFor({ state: "hidden", timeout: 120000 });
  return { page, errors, posted, dialog: page.getByRole("dialog", { name: "Welcome to OpenScim" }) };
}

try {
  // --- 1. shown; Escape and Tab keep it; a guest joins ------------------------------------------
  {
    const { page, errors, posted, dialog } = await open("/");
    await dialog.waitFor({ timeout: 15000 });
    assert.equal(await dialog.getByRole("button", { name: "Sign in with GitHub" }).count(), 1, "a GitHub button");
    const discord = dialog.getByRole("button", { name: "Sign in with Discord" });
    await page.waitForFunction(() => document.activeElement?.textContent === "Sign in with Discord", null, { timeout: 5000 });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    assert.equal(await dialog.isVisible(), true, "Escape does not close it");
    // Shift+Tab from the first control goes to the last, Tab from there back to the first.
    await discord.focus();
    await page.keyboard.press("Shift+Tab");
    assert.equal(await dialog.evaluate((el) => el.contains(document.activeElement)), true, "the focus stays in the window");
    for (let i = 0; i < 5; i++) await page.keyboard.press("Tab");
    assert.equal(await dialog.evaluate((el) => el.contains(document.activeElement)), true);
    const input = dialog.getByRole("textbox", { name: /guest name/i });
    assert.equal(await input.getAttribute("maxlength"), "18");
    assert.equal(await input.getAttribute("autocomplete"), "off");
    await input.fill("Bob");
    assert.equal(await dialog.getByText("3 / 18").count(), 1);
    await dialog.getByRole("button", { name: "Join as guest" }).click();
    await dialog.waitFor({ state: "detached", timeout: 5000 });
    assert.deepEqual(posted, [{ name: "Bob" }]);
    assert.deepEqual(errors, []);
    await page.close();
  }

  // --- 2. the server down: the message and the way on ------------------------------------------
  {
    const { page, dialog } = await open("/", { guest: 503 });
    await dialog.waitFor({ timeout: 15000 });
    await dialog.getByRole("textbox", { name: /guest name/i }).fill("Bob");
    await dialog.getByRole("button", { name: "Join as guest" }).click();
    await dialog.getByRole("status").filter({ hasText: "Can't reach the server." }).waitFor({ timeout: 5000 });
    await dialog.getByRole("button", { name: "Continue without an account" }).click();
    await dialog.waitFor({ state: "detached", timeout: 5000 });
    await page.close();
  }

  // --- 3. no providers: no window ---------------------------------------------------------------
  {
    const { page, dialog } = await open("/", { providers: false });
    await page.waitForTimeout(1500);
    assert.equal(await dialog.count(), 0);
    await page.close();
  }

  // --- 4. a fight's page: no window -------------------------------------------------------------
  {
    const { page, dialog } = await open("/vardorvis/");
    await page.waitForTimeout(1500);
    assert.equal(await dialog.count(), 0);
    await page.close();
  }
} finally {
  await browser.close();
}
console.log("ok");
