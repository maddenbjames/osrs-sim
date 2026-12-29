// The Fortis Colosseum's waves' own judges of its combat achievements (its descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). The Colosseum's 13 tasks are the wiki's (client/combatAchievements/
// tasks.js); its waves here are 1 to 11 (from any wave, to a victory after the 11th), and Sol Heredit is his own fight
// (client/encounters/sol-heredit/combatAchievements.js judges his). Four wave tasks are judged here:
// - "Complete Wave 4 without taking avoidable damage from a Manticore": no damage from a manticore ("Manticore",
//   its name in constants.js) on a style the player did not pray against, from the 4th wave's start to its end;
// - "Complete Wave 7 without the Minotaur ever healing other enemies": no heal of the minotaur's (its attack
//   "colosseum_minotaur_heal", minotaur.js) in the 7th wave;
// - "Complete Wave 11 with either 'Red Flag', 'Dynamic Duo', or 'Doom II' active": as the 11th wave ends, the run's
//   modifiers (its snapshot's `modifiers`: redflag, dynamicduo, or doom at level 2).
// inferred: a wave's task is completed with the run's victory, as every task is with a kill, though the game completes
// it as the wave ends.
// - "Kill a Jaguar Warrior using a Claw-type weapon special attack": a Jaguar Warrior (its type, constants.js) died
//   while the player's last attack at it was a special attack with a claw (data/weaponCategories.js, "claw").
//   inferred: the attack that started last stands for the hit that killed it.
// Not tracked yet: the two whole-run times (Sol Heredit is a fight of his own here).
import { unless } from "../../combatAchievements/judges.js";
import { getWeaponCategoryOrUnarmed } from "../../data/weaponCategories.js";

const jaguarNpcTypeId = 12810; // constants.js, colosseum_jaguar_warrior

const manticoreUnprayed = (run) => run.hits.Manticore?.unprayedDamaged ?? 0;

export const colosseumCombatAchievements = {
  observe(state, facts, { events, run, engine }) {
    // I was here first!: a Jaguar Warrior whose last attack of the player's was a claw's special attack, as it died.
    const weapon = engine?.player?.()?.equipment?.weapon;
    for (const event of events) {
      if (event.type === "attack_started" && event.sourceId === "player" && event.targetId) {
        (facts.clawSpecOn ??= {})[event.targetId] = Boolean(event.usingSpecialAttack) && getWeaponCategoryOrUnarmed(weapon) === "claw";
      }
    }
    for (const npc of engine?.worldState?.getNpcs?.() ?? []) if (npc.npcTypeId === jaguarNpcTypeId) (facts.jaguars ??= {})[npc.id] = true;
    for (const event of events) {
      if (event.type === "actor_died" && facts.jaguars?.[event.actorId] && facts.clawSpecOn?.[event.actorId]) facts.jaguarClawed = true;
    }
    const wave = state.wave;
    if (wave !== facts.wave) {
      // The wave just ended: what it kept.
      if (facts.wave === 4 && wave > 4 && manticoreUnprayed(run) === facts.manticoreAtStart) facts.wave4 = true;
      if (facts.wave === 7 && wave > 7 && !facts.healed) facts.wave7 = true;
      facts.wave = wave;
      facts.manticoreAtStart = manticoreUnprayed(run);
      facts.healed = false;
    }
    if (events.some((event) => event.type === "zuk_attack" && event.attack === "colosseum_minotaur_heal")) facts.healed = true;
    if (wave === 11) facts.modifiers = { ...state.modifiers };
  },
  judges: {
    // The 4th and 7th: met as the wave ended (the run's victory is after the 11th).
    Furball: {
      check: (run) => Boolean(run.facts.wave4),
      failed: (run) => run.facts.wave === 4 && manticoreUnprayed(run) > run.facts.manticoreAtStart && "You took avoidable damage from a Manticore.",
    },
    Denied: {
      check: (run) => Boolean(run.facts.wave7),
      failed: (run) => run.facts.wave === 7 && run.facts.healed && "The Minotaur healed another enemy.",
    },
    "I was here first!": { check: (run) => Boolean(run.facts.jaguarClawed) },
    "One-off": {
      check: (run) => {
        const mods = run.facts.modifiers ?? {};
        return run.facts.wave === 11 && Boolean(mods.redflag || mods.dynamicduo || mods.doom >= 2);
      },
    },
  },
};
