// The Maggot King's own judges of his combat achievements (his descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). His 9 tasks are the wiki's (client/combatAchievements/tasks.js); the kill
// counts and the twelve without leaving are judged by the shared judges, six here.
// - Trying to fit in (WIKI, its page, the table of weapons found in Vampyrium): only those weapons equipped, by name
//   (data/equipment.js), or none; off-hands and spells are allowed (WIKI: "off-hand items ... can be used", "Magic
//   spells are acceptable");
// - King-sized clobbering (WIKI: "without missing a single melee punish"): a melee attack of the player's on him on
//   every tick his slam lands (encounter.js: the punish, `isPunish`), the slams from his snapshot's `slam`.
//   inferred: a slam missed is one with no melee attack on him as it lands, whether or not the punish hits;
// - Perfect Maggot King (WIKI: "without taking any avoidable damage or him ever being healed", the bile "even if no
//   damage is registered"): no hit of his bile, carrion, slam or larvae on the player at all (their names,
//   encounter.js and larvae.js), and no heal of his (a heal hitsplat on him).
// - Digging in: no more than 40 tiles moved (WIKI), each tick's step counted by its longer side, so a run's two
//   tiles a tick are two;
// - Cordoned Off: never beyond the back row of the playable area (WIKI): the player's floor is y 33 to 36 with him
//   to the north (ids.js, `floor`), so the back row is y 33, where the player comes in;
// - Maggot King Speed Chaser: the first 5 kills of a visit within 9 minutes (WIKI: "the first five kills of the
//   instance"). inferred: their fights' ticks, from each fight's first tick; the wiki gives no respawn time, and
//   none is added.
import { unless } from "../../combatAchievements/judges.js";
import { getEquipmentDefinition } from "../../data/equipment.js";
import { tickSeconds } from "../../combatAchievements/runs.js";

const mostTiles = 40; // WIKI: Digging in
// WIKI (Trying to fit in): the weapons found in Vampyrium.
const vampyriumWeapons = new Set([
  "Sunspear", "Crimson kisten", "Blisterwood stake", "Mithril spear", "Mithril 2h sword", "Adamant spear", "Adamant battleaxe",
  "Adamant longsword", "Adamant halberd", "Adamant 2h sword", "Rune spear", "Rune battleaxe", "Rune longsword", "Rune halberd",
  "Rune 2h sword", "Dragon battleaxe", "Dragon longsword", "Dragon halberd",
]);
const hisHits = ["Poisonous bile", "Sticky bile", "Carrion", "Carrion fragment", "Head slam", "Ur-maggot larvae"];
const bossActorId = "maggot-king"; // encounter.js; not imported, as encounter.js imports this
const backRowY = 33; // ids.js: floor.minY, the row farthest from him
const firstKills = 5; // WIKI: Maggot King Speed Chaser
const speedTicks = Math.floor((9 * 60) / tickSeconds); // WIKI: "within 9 minutes"

export const maggotKingCombatAchievements = {
  observe(state, facts, { events, engine }) {
    const player = engine.player?.();
    const position = player?.position;
    if (position && position[1] > backRowY) facts.leftBackRow = true;
    const weapon = player?.equipment?.weapon;
    if (weapon !== undefined && !vampyriumWeapons.has(getEquipmentDefinition(weapon)?.name)) facts.otherWeapon = true;
    // The slam: the tick it lands, while the snapshot shows it coming; on that tick, a melee attack on him or not.
    const tick = engine.getState().currentTick;
    if (state.slam?.landsAt !== undefined) facts.slamLandsAt = state.slam.landsAt;
    if (facts.slamLandsAt === tick) {
      const punished = events.some((event) => event.type === "attack_started" && event.sourceId === "player" && event.targetId === bossActorId && String(event.attackKind ?? event.style ?? "").startsWith("melee"));
      if (!punished) facts.punishMissed = true;
      facts.slamLandsAt = undefined;
    }
    if (events.some((event) => event.type === "hitsplat_spawned" && event.targetId === bossActorId && event.hitsplatType === "heal")) facts.healed = true;
  },
  judges: {
    "Digging in": unless((run) => run.tilesMoved > mostTiles, "You moved more than 40 tiles."),
    "Cordoned Off": unless((run) => Boolean(run.facts.leftBackRow), "You moved beyond the back row."),
    "Trying to fit in": unless((run) => Boolean(run.facts.otherWeapon), "You used a weapon not found in Vampyrium."),
    "King-sized clobbering": unless((run) => Boolean(run.facts.punishMissed), "You missed a melee punish."),
    "Perfect Maggot King": unless(
      (run) => hisHits.some((source) => (run.hits[source]?.count ?? 0) > 0) || Boolean(run.facts.healed),
      "You took avoidable damage, or the Maggot King was healed.",
    ),
    "Maggot King Speed Chaser": {
      check: (run, progress) => {
        const ticks = progress.killTicks ?? [];
        return ticks.length === firstKills && ticks.reduce((sum, each) => sum + each, 0) <= speedTicks;
      },
      target: (progress) => ({ current: Math.min(progress.killTicks?.length ?? 0, firstKills), of: firstKills }),
    },
  },
};
