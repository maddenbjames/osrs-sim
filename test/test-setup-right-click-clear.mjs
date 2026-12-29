// In the setup window, a right click on an equipment or inventory slot empties it, as the slot picker's Clear does,
// without opening the picker; on an empty slot it does nothing.
import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {browserOptions} from "../tools/browser.mjs";

const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage();
  await page.goto(process.env.TEST_ORIGIN + "/");
  await page.getByRole("button", {name: "Menu", exact: true}).click();
  await page.getByText("Encounters", {exact: true}).click();
  await page.getByPlaceholder("Search encounters...").fill("hydra");
  await page.getByText("Alchemical Hydra", {exact: true}).first().click();
  await page.getByRole("button", {name: "Edit setup", exact: true}).click();

  // The Hydra's first setup wears a helmet and fills inventory slot 1.
  const head = page.locator(".equip-grid button[aria-label^='Head:']");
  const firstSlot = page.locator(".inventory-grid button[aria-label^='Inventory slot 1:']");
  await head.waitFor();
  assert.notEqual(await head.getAttribute("aria-label"), "Head: empty");
  assert.notEqual(await firstSlot.getAttribute("aria-label"), "Inventory slot 1: empty");

  await head.click({button: "right"});
  await page.waitForFunction(() => document.querySelector(".equip-grid button[aria-label^='Head:']")?.getAttribute("aria-label") === "Head: empty");
  await firstSlot.click({button: "right"});
  await page.waitForFunction(
    () => document.querySelector(".inventory-grid button[aria-label^='Inventory slot 1:']")?.getAttribute("aria-label") === "Inventory slot 1: empty",
  );
  assert.equal(await page.locator(".slot-picker__current").count(), 0, "no picker opened");

  // Again on the now empty slot: still empty, still no picker.
  await head.click({button: "right"});
  assert.equal(await head.getAttribute("aria-label"), "Head: empty");
  assert.equal(await page.locator(".slot-picker__current").count(), 0);

  // A left click still opens the picker.
  await head.click();
  await page.locator(".slot-picker__current").waitFor();
  console.log("A right click empties an equipment and an inventory slot of the setup without opening the picker.");
} finally {
  await browser.close();
}
