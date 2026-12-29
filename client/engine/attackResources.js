import { getBaseItemId } from "../data/itemVariants.js";
import { weaponRequiresAmmo, isAmmoCompatibleWithWeapon } from "./ammunition.js";
import { checkSpellRequirements } from "./spells.js";
import { getSpellDefinition } from "../data/combatSpells.js";
import { getSalamander } from "./weapons.js";
var NO_ATTACK_RESOURCES = {
  kind: "none",
  source: "none",
};
function isAmmoUsableWithWeapon(weaponId, ammo) {
  return ammo !== null && isAmmoCompatibleWithWeapon(weaponId, ammo.id);
}
// A weapon that fires ammunition and has none it can fire: none at all, or only ammunition of another kind.
function ammoRefusalReason(supplies) {
  return supplies.equippedAmmo || supplies.quiverAmmo ? "wrong-ammo" : "no-ammo";
}
function resolveAttackResources(attackSetup) {
  const activeSpell = "activeSpell" in attackSetup ? attackSetup.activeSpell : attackSetup.supplies.selectedSpell;
  const spellId = attackSetup.manualCastSpell ?? ("magic" === attackSetup.formulaStyle ? activeSpell : null);
  // A salamander attacks with every style (Scorch, Flare, Blaze) on its own tar (WIKI: Salamander, "Salamanders and
  // fuel"), and Blaze is no spell. Without its tar it does not attack (inferred: the wiki does not say). A spell cast
  // by hand is a spell, as from any weapon.
  const salamander = attackSetup.manualCastSpell ? undefined : getSalamander(attackSetup.weaponId);
  if (salamander !== undefined) {
    return attackSetup.supplies.equippedAmmo?.id === salamander.tarId
      ? { kind: "ammo", source: "equipped", ammoId: salamander.tarId }
      : { kind: "unavailable", source: "none" };
  }
  if (spellId) {
    // A spell is cast from the book the player is on (WIKI: Spellbook): one of another book cannot be.
    const spellbook = attackSetup.supplies.spellbook;
    const spellOfAnotherBook = spellbook !== undefined && getSpellDefinition(spellId)?.spellbook !== spellbook;
    if (spellOfAnotherBook) {
      return {
        kind: "unavailable",
        source: "none",
        reason: "spell-other-book",
        spellId: spellId,
      };
    }
    const requirements = checkSpellRequirements(spellId, {
      equipment: attackSetup.equipment,
      inventory: attackSetup.inventory,
      runePouch: attackSetup.supplies.runePouch,
      ...(undefined === attackSetup.magicLevel
        ? {}
        : {
            magicLevel: attackSetup.magicLevel,
          }),
    });
    if (requirements.ok) {
      return {
        kind: "spell",
        source: "none",
        spellId: spellId,
      };
    } else {
      // Why it cannot be cast ("missing-runes", "missing-level" or "unknown-spell"), for the game message (launch.js).
      return {
        kind: "unavailable",
        source: "none",
        reason: requirements.reason,
        spellId: spellId,
      };
    }
  }
  switch (undefined === attackSetup.weaponId ? undefined : getBaseItemId(attackSetup.weaponId)) {
    case 29000: // Eclipse atlatl
    case 29851: // Eclipse atlatl
      if (28991 === attackSetup.supplies.equippedAmmo?.id) { // Atlatl dart
        return {
          kind: "ammo",
          source: "equipped",
          ammoId: 28991,
        };
      } else {
        return {
          kind: "unavailable",
          source: "none",
          reason: ammoRefusalReason(attackSetup.supplies),
        };
      }
    case 12926: // Toxic blowpipe
      return {
        kind: "ammo",
        source: "blowpipe",
        ammoId: 11230,
      };
    default: {
      const weaponId = attackSetup.weaponId;
      if (undefined !== weaponId && isAmmoUsableWithWeapon(weaponId, attackSetup.supplies.equippedAmmo)) {
        return {
          kind: "ammo",
          source: "equipped",
          ammoId: attackSetup.supplies.equippedAmmo.id,
        };
      } else if (
        weaponId !== undefined &&
        isAmmoUsableWithWeapon(weaponId, attackSetup.supplies.quiverAmmo)
      ) {
        return {
          kind: "ammo",
          source: "quiver",
          ammoId: attackSetup.supplies.quiverAmmo.id,
        };
      } else if (weaponRequiresAmmo(weaponId)) {
        return {
          kind: "unavailable",
          source: "none",
          reason: ammoRefusalReason(attackSetup.supplies),
        };
      } else {
        return NO_ATTACK_RESOURCES;
      }
    }
  }
}
export { NO_ATTACK_RESOURCES, resolveAttackResources };
