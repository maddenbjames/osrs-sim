// The Corrupted Hunllef's own judges of its combat achievements (its descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). Its 11 tasks are the wiki's (client/combatAchievements/tasks.js); six are
// judged here. The fight here is its room alone, prepared for, so the tasks of the Gauntlet's preparation (the armour,
// weapons and egniol made, the gauntlet's time) are not tracked.
// - the Corrupted Gauntlet's kill counts: its kills that counted. inferred: a kill of the Hunllef is a gauntlet
//   completed, as the gauntlet ends with it;
// - 3, 2, 1 - Mage: no damage on a style the player did not pray against (its tornadoes, floor and stomp are not
//   prayed against, and do not count).
// - Perfect Corrupted Hunllef (WIKI: "without taking damage from: Tornadoes, Damaging Floor or Stomp Attacks. Also, do
//   not take damage off prayer and do not attack the Corrupted Hunllef with the wrong weapon"): none of the three
//   hazards' damage (encounter.js names them), none off prayer, and no attack of the player's at it on the style it
//   protects (its overhead, as the tick before the attack ended). inferred: an attack counts as it starts, whether or
//   not it lands.
// - Corrupted Warrior (WIKI: "with a full set of perfected corrupted armour equipped"): the perfected helm, body and
//   legs (their ids in data/equipment.js) worn on the last tick seen of the fight. inferred: worn at the kill.
import { kills, unless } from "../../combatAchievements/judges.js";

const bossActorId = "corrupted-hunllef"; // encounter.js's bossId; not imported, as encounter.js imports this
const hazards = ["Corrupted Hunllef's tornado", "Corrupted Hunllef's floor", "Corrupted Hunllef's stomp"];
const perfected = { head: 23842, body: 23845, legs: 23848 }; // Corrupted helm, body and legs (perfected)

const unprayedDamage = (run) => Object.values(run.hits).some((seen) => seen.unprayedDamaged > 0);

export const corruptedHunllefCombatAchievements = {
  observe(state, facts, { events = [], engine }) {
    for (const event of events) {
      if (event.type === "attack_started" && event.sourceId === "player" && event.targetId === bossActorId && facts.protection === event.style) facts.wrongStyle = true;
    }
    const boss = engine.worldState?.getNpcs?.().find((npc) => npc.id === bossActorId);
    if (boss?.overheadPrayers?.length) facts.protection = boss.overheadPrayers[0];
    const equipment = engine.player?.()?.equipment ?? {};
    facts.perfectedSet = Object.entries(perfected).every(([slot, id]) => equipment[slot] === id);
  },
  judges: {
    "Corrupted Gauntlet Veteran": kills(5),
    "Corrupted Gauntlet Master": kills(10),
    "Corrupted Gauntlet Grandmaster": kills(50),
    "3, 2, 1 - Mage": unless(unprayedDamage, "You took damage off prayer."),
    "Perfect Corrupted Hunllef": unless(
      (run) => hazards.some((source) => (run.hits[source]?.damaged ?? 0) > 0) || unprayedDamage(run) || Boolean(run.facts.wrongStyle),
      "You took avoidable damage, or attacked with the style it protects.",
    ),
    "Corrupted Warrior": { check: (run) => Boolean(run.facts.perfectedSet) },
  },
};
