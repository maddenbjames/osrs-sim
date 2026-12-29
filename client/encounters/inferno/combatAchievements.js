// The Inferno's own judges of its combat achievements (its descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). Its 12 tasks are the wiki's, of TzKal-Zuk (client/combatAchievements/
// tasks.js); none is worded as the shared judges read, so all are judged here.
// - A run counts from wave 1 only: one started at a later wave, or kept on one wave (its practice "pinned" wave), is
//   a practice and does not count (noteAid), as the tasks are of the whole Inferno ("Complete the Inferno",
//   "during any wave"). A restart part-way is a new run, which the tracker already does not count.
// - Inferno Grandmaster, Inferno Speed-Runner: completions that counted, 5; and one under 65 minutes (WIKI: "in less
//   than 65 minutes"), from the run's first tick.
// - Half-Way There: a Jal-Zek (the magers, `npcKind` "mager") died. inferred: completed with the run, as every task
//   is with a kill here, though the game completes it as the Jal-Zek dies.
// - The Floor Is Lava: no Jal-ImKot dug ("meleer_dig_down", meleer.js).
// - Playing with Jads: wave 68 ended (the wave became 69) within 30 seconds of the first Jad of wave 68 dying.
//   inferred: "within" takes the 30 seconds themselves in (50 ticks).
// - No Luck Required: no attack of TzKal-Zuk's at the player (a `zuk_attack` from "zuk" at "player"; at his shield
//   it is not at the player), and no damage from a JalTok-Jad (the hits of the Jads' types, constants.js).
// - Nibblers, Begone!: no pillar down before wave 67 (the snapshot's `pillars`, `intact`).
// - Wasn't Even Close: the player's hitpoints never below 50.
// - Budget Setup: no Twisted Bow (20997, its id in the item data) equipped.
// - Nibbler Chaser: no spell cast (an attack with a spell; a powered staff's own attack is not a spell).
// - Facing Jad Head-on II: no ranged or magic weapon equipped before wave 69, by its weapon category
//   (data/weaponCategories.js: bows, crossbows, thrown weapons and chinchompas; staves and powered staves).
// - Jad? What Are You Doing Here?: no Jad died in wave 69 (the one that spawns with TzKal-Zuk).
import { kills, unless } from "../../combatAchievements/judges.js";
import { noteAid, ticksUnder, killTicks, elapsedTicks } from "../../combatAchievements/runs.js";
import { getWeaponCategoryOrUnarmed } from "../../data/weaponCategories.js";
import { infernoNpcTypeIds, zukJadNpcTypeId } from "./constants.js";

const twistedBow = 20997; // its id in client/data/equipment.js
const rangedOrMagic = new Set(["bow", "crossbow", "thrown", "chinchompa", "staff", "powered_staff"]);
const jadTypes = new Set([infernoNpcTypeIds.jad, zukJadNpcTypeId]);
const jadsWindowTicks = 50; // WIKI: "within 30 seconds", 50 ticks
const pillarsFrom = 67; // WIKI: "before wave 67"
const lowestHp = 50; // WIKI: "below 50"
const speedTicks = ticksUnder(65 * 60); // WIKI: "in less than 65 minutes"

export const infernoCombatAchievements = {
  observe(state, facts, { events, run, engine }) {
    const wave = state.wave ?? 0;
    if (state.startWave !== undefined && state.startWave !== 1) noteAid(run, `started at wave ${state.startWave}`);
    if (state.pinnedWave !== undefined) noteAid(run, "a wave kept on");
    const tick = engine.getState().currentTick;
    for (const event of events) {
      if (event.type === "zuk_death" && event.npcKind === "mager") facts.zekKilled = true;
      if (event.type === "zuk_death" && event.npcKind === "jad" && wave === 68) facts.firstJad68 ??= tick;
      if (event.type === "zuk_death" && event.npcKind === "jad" && wave === 69) facts.zukJadKilled = true;
      if (event.type === "inferno_ability" && event.ability === "meleer_dig_down") facts.meleerDug = true;
      if (event.type === "zuk_attack" && event.sourceId === "zuk" && event.targetId === "player") facts.zukAttacked = true;
    }
    if (wave >= 69 && facts.firstJad68 !== undefined && facts.wave68EndedTick === undefined) facts.wave68EndedTick = tick;
    if (wave < pillarsFrom && (state.pillars ?? []).some((pillar) => !pillar.intact)) facts.pillarFell = true;
    const player = engine.player?.();
    if ((player?.vitals?.hp ?? lowestHp) < lowestHp) facts.belowHp = true;
    const weapon = player?.equipment?.weapon;
    if (weapon === twistedBow) facts.twistedBow = true;
    if (wave < 69 && weapon !== undefined && rangedOrMagic.has(getWeaponCategoryOrUnarmed(weapon))) facts.rangedOrMagicBefore69 = true;
    const history = engine.damageHistory ?? [];
    if ((facts.historyIndex ?? 0) > history.length) facts.historyIndex = 0;
    for (facts.historyIndex ??= 0; facts.historyIndex < history.length; facts.historyIndex++) {
      const hit = history[facts.historyIndex];
      if (hit.targetId === "player" && (hit.effectiveDamage ?? 0) > 0 && jadTypes.has(hit.sourceNpcTypeId)) facts.jadDamage = true;
    }
  },
  judges: {
    "Inferno Grandmaster": kills(5),
    "Inferno Speed-Runner": {
      check: (run) => killTicks(run) <= speedTicks,
      failed: (run) => elapsedTicks(run) > speedTicks && "You did not complete the Inferno in time.",
    },
    "Half-Way There": { check: (run) => Boolean(run.facts.zekKilled) },
    "The Floor Is Lava": unless((run) => Boolean(run.facts.meleerDug), "A Jal-ImKot dug."),
    "Playing with Jads": {
      check: (run) => run.facts.wave68EndedTick !== undefined && run.facts.wave68EndedTick - run.facts.firstJad68 <= jadsWindowTicks,
      failed: (run) =>
        run.facts.firstJad68 !== undefined &&
        (run.facts.wave68EndedTick ?? run.lastTick) - run.facts.firstJad68 > jadsWindowTicks &&
        "Wave 68 was not completed within 30 seconds of the first JalTok-Jad dying.",
    },
    "No Luck Required": unless((run) => Boolean(run.facts.zukAttacked || run.facts.jadDamage), "TzKal-Zuk attacked you, or a JalTok-Jad damaged you."),
    "Nibblers, Begone!": unless((run) => Boolean(run.facts.pillarFell), "A pillar fell before wave 67."),
    "Wasn't Even Close": unless((run) => Boolean(run.facts.belowHp), "Your hitpoints fell below 50."),
    "Budget Setup": unless((run) => Boolean(run.facts.twistedBow), "You equipped a Twisted Bow."),
    "Nibbler Chaser": unless((run) => run.spells.size > 0, "You cast a magic spell."),
    "Facing Jad Head-on II": unless((run) => Boolean(run.facts.rangedOrMagicBefore69), "You equipped a range or mage weapon before wave 69."),
    "Jad? What Are You Doing Here?": unless((run) => Boolean(run.facts.zukJadKilled), "You killed the JalTok-Jad of wave 69."),
  },
};
