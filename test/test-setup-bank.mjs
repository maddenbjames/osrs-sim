// The setup window's bank mode: a screen of its own, the items on one side and the inventory on the other. A left
// click on an item withdraws as many as the quantity chosen along the items' foot, each into the next empty slot; a
// right click offers each quantity; a click on an inventory item puts back as many of it as that quantity, and a right
// click one. Done returns to the setup window, which
// has what was withdrawn. The worn equipment stands beside: a shift-click on a bank item wears it, a shift-click on an
// inventory item wears it and puts what was worn in its place, and a click on a worn item takes it off. A drag in the inventory
// swaps two slots. The spellbook's selector and the rune pouch's row are there as in the setup window.
import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {browserOptions} from "../tools/browser.mjs";

const browser = await chromium.launch(browserOptions);
try {
  const page = await browser.newPage();
  await page.goto(process.env.TEST_ORIGIN + "/");
  await page.evaluate(() => { localStorage.removeItem("osrs-setup-bank-quantity"); localStorage.removeItem("osrs-setup-bank-x"); });
  await page.getByRole("button", {name: "Menu", exact: true}).click();
  await page.getByText("Encounters", {exact: true}).click();
  await page.getByPlaceholder("Search encounters...").fill("hydra");
  await page.getByText("Alchemical Hydra", {exact: true}).first().click();
  await page.getByRole("button", {name: "Edit setup", exact: true}).click();

  const setupSlots = page.locator(".inventory-grid:not(.setup-bank__grid) button[aria-label^='Inventory slot ']");
  await setupSlots.first().waitFor();
  // Empty the whole inventory with right clicks.
  for (let index = 0; index < 28; index++) await setupSlots.nth(index).click({button: "right"});

  await page.getByRole("button", {name: "Bank mode", exact: true}).click();
  const bank = page.locator(".slot-picker--bank");
  await bank.waitFor();
  const slots = bank.locator(".setup-bank__grid button[aria-label^='Inventory slot ']");
  assert.equal(await slots.count(), 28);
  const held = async (name) => (await slots.evaluateAll((buttons, wanted) => buttons.filter((button) => button.getAttribute("aria-label").split(": ")[1].startsWith(wanted)).length, name));
  const empty = () => held("empty");
  assert.equal(await empty(), 28);

  // What the fights' loadouts hold comes first in each tab, under a heading of its own; the Hydra's own setup wears
  // its helmet, so that is among them, and a search that finds only such items has no second heading.
  const sections = () => bank.locator(".slot-picker__bank-section").allTextContents();
  assert.deepEqual(await sections(), ["In loadouts", "Everything else"]);
  const firstSection = () => bank.locator(".slot-picker__list--bank").evaluate((list) => {
    const names = [];
    for (const child of [...list.children].slice(1)) {
      if (child.classList.contains("slot-picker__bank-section")) break;
      names.push(child.getAttribute("aria-label"));
    }
    return names;
  });
  const wornHelmet = (await bank.locator(".equip-grid button[aria-label^='Head:']").getAttribute("aria-label")).slice("Head: ".length).split(/[.,]/)[0];
  assert.ok((await firstSection()).includes(wornHelmet), wornHelmet + " in " + (await firstSection()).slice(0, 8));
  for (const tab of ["Food", "Potions", "Runes", "Gear", "All"]) {
    await bank.getByRole("button", {name: tab, exact: true}).click();
    assert.equal((await sections())[0], "In loadouts", tab);
  }
  await bank.getByRole("combobox").fill("anglerfish");
  assert.deepEqual(await sections(), ["In loadouts"]);
  assert.deepEqual(await firstSection(), ["Anglerfish"]);
  await bank.getByRole("combobox").fill("");
  if (process.env.BANK_SHOT) { await page.waitForTimeout(1500); await page.screenshot({path: process.env.BANK_SHOT}); }

  // The equipment. The Hydra's first setup wears a helmet: a click takes it off, and bank mode stays.
  const head = bank.locator(".equip-grid button[aria-label^='Head:']");
  const worn = async () => (await head.getAttribute("aria-label")).slice("Head: ".length);
  const helmet = (await worn()).split(/[.,]/)[0];
  assert.notEqual(helmet, "empty");
  await head.click();
  assert.equal(await worn(), "empty");
  assert.equal(await bank.count(), 1);
  // A shift-click on the bank's item wears it and withdraws nothing.
  await bank.getByRole("combobox").fill(helmet);
  const helmetOption = bank.getByRole("option", {name: helmet, exact: true});
  await helmetOption.click({modifiers: ["Shift"]});
  assert.ok((await worn()).startsWith(helmet), await worn());
  assert.equal(await empty(), 28);
  // The right click's menu offers Wear for what can be worn.
  await head.click();
  await helmetOption.click({button: "right"});
  await bank.getByRole("menuitem", {name: "Wear", exact: true}).click();
  assert.ok((await worn()).startsWith(helmet));
  // From the inventory: another helmet is withdrawn, and a shift-click on it wears it and leaves the first in its slot.
  await bank.getByRole("combobox").fill("helm");
  const labels = await bank.getByRole("option").evaluateAll((options) => options.map((option) => option.getAttribute("aria-label")));
  const other = labels.find((label) => label !== helmet && !label.includes("unverified") && !label.startsWith(helmet));
  assert.ok(other, "another helmet to wear");
  await bank.getByRole("option", {name: other, exact: true}).click();
  assert.equal(await slots.first().getAttribute("aria-label"), "Inventory slot 1: " + other);
  await slots.first().click({modifiers: ["Shift"]});
  assert.ok((await worn()).startsWith(other), await worn());
  assert.equal(await slots.first().getAttribute("aria-label"), "Inventory slot 1: " + helmet);
  // Food is not worn: a shift-click on it does nothing.
  await slots.first().click();
  assert.equal(await empty(), 28);
  assert.equal(await bank.locator(".slot-picker__current").count(), 0, "the bank edits no one slot");
  await bank.getByRole("combobox").fill("anglerfish");
  const angler = bank.getByRole("option", {name: "Anglerfish", exact: true});
  await angler.click({modifiers: ["Shift"]});
  assert.equal(await empty(), 28);

  // A two-handed weapon worn from the inventory puts the shield in the inventory beside what it replaced, as in the
  // game. Both are then put back, and the hands are emptied.
  const hand = (slot) => bank.locator(".equip-grid button[aria-label^='" + slot + ":']");
  const inHand = async (slot) => (await hand(slot).getAttribute("aria-label")).slice(slot.length + 2);
  await bank.getByRole("combobox").fill("dragon defender");
  await bank.getByRole("option", {name: "Dragon defender", exact: true}).click({modifiers: ["Shift"]});
  assert.ok((await inHand("Shield")).startsWith("Dragon defender"), await inHand("Shield"));
  const hadWeapon = (await inHand("Weapon")) !== "empty";
  await bank.getByRole("combobox").fill("scythe of vitur");
  await bank.getByRole("option", {name: "Scythe of Vitur", exact: true}).click();
  await slots.first().click({modifiers: ["Shift"]});
  assert.ok((await inHand("Weapon")).startsWith("Scythe of Vitur"), await inHand("Weapon"));
  assert.equal(await inHand("Shield"), "empty");
  assert.equal(await held("Dragon defender"), 1, "the shield is in the inventory");
  assert.equal(await empty(), hadWeapon ? 26 : 27);
  for (let index = 0; index < 2; index++) if (!(await slots.nth(index).getAttribute("aria-label")).endsWith(": empty")) await slots.nth(index).click();
  assert.equal(await empty(), 28);
  await hand("Weapon").click();
  assert.equal(await inHand("Weapon"), "empty");
  await bank.getByRole("combobox").fill("anglerfish");

  // Quantity 1 to begin with: one click, one anglerfish, in slot 1, and the bank stays open.
  await angler.click();
  assert.equal(await slots.first().getAttribute("aria-label"), "Inventory slot 1: Anglerfish");
  assert.equal(await held("Anglerfish"), 1);
  assert.equal(await bank.count(), 1);

  // Quantity 5, then 10.
  await bank.getByRole("button", {name: "Withdraw 5", exact: true}).click();
  await angler.click();
  assert.equal(await held("Anglerfish"), 6);
  await bank.getByRole("button", {name: "Withdraw 10", exact: true}).click();
  await angler.click();
  assert.equal(await held("Anglerfish"), 16);

  // A click on an inventory item puts back as many of it as the quantity chosen: the one clicked, then from the top
  // of the inventory down. A right click puts back one whatever the quantity.
  const hint = () => bank.locator(".setup-bank__inventory .setup-bank__hint").textContent();
  await bank.getByRole("button", {name: "Withdraw 5", exact: true}).click();
  assert.match(await hint(), /put back up to 5 of it; right-click puts back one\./);
  await slots.nth(2).click();
  assert.equal(await held("Anglerfish"), 11);
  for (const index of [0, 1, 2, 3, 4]) assert.equal(await slots.nth(index).getAttribute("aria-label"), "Inventory slot " + (index + 1) + ": empty");
  assert.equal(await slots.nth(5).getAttribute("aria-label"), "Inventory slot 6: Anglerfish");
  await slots.nth(5).click({button: "right"});
  assert.equal(await held("Anglerfish"), 10);
  // X is the field's number, and more asked for than held takes what there is.
  await bank.locator(".slot-picker__bank-x").fill("4");
  await bank.getByRole("button", {name: "Withdraw 4", exact: true}).click();
  await slots.nth(15).click();
  assert.equal(await held("Anglerfish"), 6);
  assert.equal(await slots.nth(8).getAttribute("aria-label"), "Inventory slot 9: empty");
  assert.equal(await slots.nth(9).getAttribute("aria-label"), "Inventory slot 10: Anglerfish");
  await bank.getByRole("button", {name: "Withdraw All", exact: true}).click();
  assert.match(await hint(), /put back all of it/);
  await slots.nth(12).click();
  assert.equal(await empty(), 28);
  assert.equal(await bank.count(), 1, "the bank stays open");
  // Sixteen again, in the first sixteen slots.
  await bank.getByRole("button", {name: "Withdraw 10", exact: true}).click();
  await angler.click();
  await bank.getByRole("button", {name: "Withdraw 5", exact: true}).click();
  await angler.click();
  await bank.getByRole("button", {name: "Withdraw 1", exact: true}).click();
  await angler.click();
  assert.equal(await held("Anglerfish"), 16);
  assert.match(await hint(), /^Click an item here to put it back\./);
  // With quantity 1 a click puts back the one, and the next withdrawal fills that slot first.
  await slots.nth(2).click();
  assert.equal(await slots.nth(2).getAttribute("aria-label"), "Inventory slot 3: empty");
  assert.equal(await bank.count(), 1, "the bank stays open");
  await bank.getByRole("button", {name: "Withdraw 1", exact: true}).click();
  await angler.click();
  assert.equal(await slots.nth(2).getAttribute("aria-label"), "Inventory slot 3: Anglerfish");

  // A drag swaps two slots, and its release puts nothing back.
  assert.equal(await slots.nth(20).getAttribute("aria-label"), "Inventory slot 21: empty");
  const from = await slots.nth(0).boundingBox(), to = await slots.nth(20).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {steps: 8});
  assert.equal(await bank.locator(".inventory-drag-ghost").count(), 1);
  await page.mouse.up();
  assert.equal(await slots.nth(0).getAttribute("aria-label"), "Inventory slot 1: empty");
  assert.equal(await slots.nth(20).getAttribute("aria-label"), "Inventory slot 21: Anglerfish");
  assert.equal(await held("Anglerfish"), 16);

  // The right click's menu: Withdraw-X with the X of the field, then Withdraw-All to the last slot and no further.
  await bank.locator(".slot-picker__bank-x").fill("3");
  await angler.click({button: "right"});
  await bank.getByRole("menuitem", {name: "Withdraw-3", exact: true}).click();
  assert.equal(await held("Anglerfish"), 19);
  await angler.click({button: "right"});
  await bank.getByRole("menuitem", {name: "Withdraw-All", exact: true}).click();
  assert.equal(await held("Anglerfish"), 28);
  assert.match(await bank.locator(".slot-picker__bank-status").textContent(), /The inventory is full\.$/);
  await angler.click();
  assert.equal(await held("Anglerfish"), 28);

  // A rune is a stack: one slot however many are asked for, and not a second time.
  await slots.nth(0).click({button: "right"});
  await slots.nth(1).click({button: "right"});
  await bank.getByRole("combobox").fill("fire rune");
  const rune = bank.getByRole("option", {name: "Fire rune", exact: true});
  await bank.getByRole("button", {name: "Withdraw 10", exact: true}).click();
  await rune.click();
  await rune.click();
  assert.equal(await held("Fire rune"), 1);
  assert.equal(await empty(), 1);

  // The spellbook and the rune pouch: the setup window's own controls, here too. Choosing a book or a pouch slot does
  // not leave bank mode.
  const books = bank.locator(".spellbook-option");
  const checked = () => bank.locator(".spellbook-option--selected").textContent();
  const before = await checked();
  const otherBook = (await books.allTextContents()).find((name) => name !== before);
  await books.filter({hasText: otherBook}).click();
  assert.equal(await checked(), otherBook);
  assert.equal(await bank.count(), 1);
  assert.equal(await bank.locator(".rune-pouch-row").count(), 0, "no pouch held yet");
  await slots.nth(2).click({button: "right"});
  await bank.getByRole("combobox").fill("rune pouch");
  await bank.getByRole("button", {name: "Withdraw 1", exact: true}).click();
  await bank.getByRole("option", {name: "Rune pouch", exact: true}).click();
  const pouch = bank.locator(".rune-pouch-row");
  await pouch.waitFor();
  await pouch.locator(".rune-pouch-slot").first().click();
  await bank.locator(".rune-pouch-row--open").waitFor();
  assert.equal(await bank.count(), 1);
  // A rune chosen from its tray goes in the pouch slot, as in the setup window.
  const firstPouchSlot = pouch.locator(".rune-pouch-slot").first();
  const emptyLabel = await firstPouchSlot.getAttribute("aria-label");
  await pouch.locator(".rune-pouch-choice:not(.rune-pouch-choice--taken):not(.rune-pouch-choice--held)").nth(1).click();
  await page.waitForFunction((was) => document.querySelector(".slot-picker--bank .rune-pouch-slot")?.getAttribute("aria-label") !== was, emptyLabel);
  assert.equal(await bank.count(), 1);
  await slots.nth(2).click();
  await bank.getByRole("button", {name: "Withdraw 10", exact: true}).click();

  // The two deposit buttons, as the game's bank has. Deposit inventory empties it; Deposit worn items takes
  // everything off, the ammunition too. Each is off when there is nothing for it.
  const depositInventory = bank.getByRole("button", {name: "Deposit inventory", exact: true});
  const depositWorn = bank.getByRole("button", {name: "Deposit worn items", exact: true});
  await bank.getByRole("combobox").fill("anglerfish");
  await angler.click();
  const before28 = await slots.evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label")));
  const wornLabels = () => bank.locator(".equip-grid button").evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label").split(": ")[1].split(/[.,]/)[0]));
  assert.ok((await wornLabels()).some((label) => label !== "empty"));
  await depositWorn.click();
  assert.ok((await wornLabels()).every((label) => label === "empty"), String(await wornLabels()));
  assert.ok(await depositWorn.isDisabled());
  assert.deepEqual(await slots.evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label"))), before28, "the inventory is left alone");
  await depositInventory.click();
  assert.equal(await empty(), 28);
  assert.ok(await depositInventory.isDisabled());
  assert.equal(await bank.locator(".rune-pouch-row").count(), 0, "no pouch held, no pouch row");
  assert.equal(await bank.count(), 1);
  // What the rest of the test expects in the setup window.
  await bank.getByRole("combobox").fill("fire rune");
  await rune.click();
  await bank.getByRole("combobox").fill("anglerfish");
  await bank.locator(".slot-picker__bank-x").fill("27");
  await angler.click({button: "right"});
  await bank.getByRole("menuitem", {name: "Withdraw-27", exact: true}).click();

  // Done returns to the setup window, which has what was withdrawn; a slot's click there opens the one-slot picker.
  await bank.getByRole("button", {name: "Done", exact: true}).click();
  assert.equal(await bank.count(), 0);
  assert.equal(await setupSlots.nth(0).getAttribute("aria-label"), "Inventory slot 1: Fire rune");
  assert.equal(await setupSlots.nth(27).getAttribute("aria-label"), "Inventory slot 28: Anglerfish");
  await setupSlots.nth(1).click();
  await page.locator(".slot-picker__current").waitFor();
  await page.keyboard.press("Escape");
  // Escape closes bank mode too.
  await page.getByRole("button", {name: "Bank mode", exact: true}).click();
  await bank.waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await bank.count(), 0);

  // A narrow window folds the editor away, with its Bank mode button, until Edit, and again while the presets are
  // listed: the summary bar has the button then, so there is always exactly one to press.
  await page.setViewportSize({width: 640, height: 800});
  const bankButtons = page.locator("button:visible", {hasText: /^Bank mode$/});
  const pressSummary = (name) => page.locator(".loadout-phone-summary button:visible", {hasText: new RegExp("^" + name + "$")}).click();
  assert.equal(await bankButtons.count(), 1, "before Edit");
  await pressSummary("Edit");
  assert.equal(await bankButtons.count(), 1, "editing");
  await pressSummary("Change");
  assert.equal(await bankButtons.count(), 1, "the presets listed");
  await bankButtons.click();
  await bank.waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await bank.count(), 0);
  console.log("The setup's bank mode withdraws 1, 5, 10, X and All into the next empty slots, and a click puts back as many.");
} finally {
  await browser.close();
}
