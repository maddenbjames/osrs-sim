// The powered staves' base max hits at Magic 99 (client/engine/weapons.js, getPoweredStaffBaseMaxHit), as the wiki
// gives them (WIKI: Maximum magic hit, and the staves' pages), and the Warped sceptre's whole range.
import assert from "node:assert/strict";
import { loadEnvironment } from "../tools/determinism/harness.mjs";

await loadEnvironment();
const { getPoweredStaffBaseMaxHit } = await import("../client/engine/weapons.js");

for (const [weaponId, name, atMagic99] of [
  [11907, "Trident of the Seas", 28], [12899, "Trident of the Swamp", 31], [22323, "Sanguinesti staff", 33],
  [27275, "Tumeken's shadow", 34], [28585, "Warped sceptre", 24], [22555, "Thammaron's sceptre", 25],
  [27665, "Accursed sceptre", 27], [28796, "Bone staff", 38], [23898, "Crystal staff (basic)", 23],
  [31113, "Eye of Ayak", 27], [34725, "Zorya's tome", 23], [24425, "Eldritch nightmare staff", 44],
  [22516, "Dawnbringer", 15],
]) {
  assert.equal(getPoweredStaffBaseMaxHit(weaponId, 99), atMagic99, name);
}
// WIKI (Warped sceptre): "starting at 16 with level 62, up to a maximum of 24 at level 99"; 20 at 81-85, 21 at 86-89.
for (const [magic, maxHit] of [[62, 16], [81, 20], [85, 20], [86, 21], [89, 21], [99, 24]]) {
  assert.equal(getPoweredStaffBaseMaxHit(28585, magic), maxHit, "Warped sceptre at " + magic);
}
// WIKI (Dawnbringer): the Trident of the swamp's max hit, "then divided by 2 and floored"; "always has a max hit of at least 2".
for (const [magic, maxHit] of [[1, 2], [50, 7], [99, 15], [112, 17]]) {
  assert.equal(getPoweredStaffBaseMaxHit(22516, magic), maxHit, "Dawnbringer at " + magic);
}
console.log("ok: the powered staves' max hits");
