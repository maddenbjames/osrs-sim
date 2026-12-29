// Scurrius's own judges of his combat achievements (his descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). His 5 tasks are the wiki's (client/combatAchievements/tasks.js); the two kill
// counts are judged by the shared judges, the other three here. Two of them ask for "a private instance": the
// set-up's solo lair, his NPC type 7222 (encounter.js, `lairs`), not the public one.
// - Sit Rat: the tick he dies, the player's weapon is a ratbane one (WIKI: the Bone mace, Bone shortbow and Bone
//   staff; isRatBoneWeapon). inferred: the weapon held as he dies is the one that finished him.
// - Perfect Scurrius: no damage from his tail swipe (his melee) or the falling bricks, and every bolt (magic) and fur
//   ball (ranged) prayed against as it lands (the engine's `prayedCorrectly`, checked at impact as encounter.js has
//   them). His hits are all named "Scurrius" (getNpcDamageSourceLabel), so they are told apart by their attack type.
//   His rats' bites are not among them.
// - Efficient Pest Control: six of his giant rats killed within 3 seconds: the sixth at most 5 ticks after the first.
//   inferred: "in 3 seconds" takes in 5 ticks, a wave killed a rat a tick with a ratbane weapon (WIKI: no attack
//   cooldown on his rats), the play the task is made for.
import { isRatBoneWeapon } from "../../engine/playerAttack/profiles.js";
import { unless } from "../../combatAchievements/judges.js";
import { npcTypeIds } from "./ids.js";

// His actor's id and his hits' names, as encounter.js gives them; not imported, as encounter.js imports this.
const bossActorId = "scurrius";
const his = "Scurrius";
const bricks = "Falling bricks";
const ratPrefix = "scurrius-rat-";
const pestRats = 6;
const pestTicks = 5; // WIKI: "in 3 seconds"; inferred: up to 5 ticks from the first to the sixth

const notPrivate = (run) => run.facts.privateInstance === false;
const avoidable = (run) => Boolean(run.facts.swipeDamage || run.facts.unprayed) || (run.hits[bricks]?.damaged ?? 0) > 0;

export const scurriusCombatAchievements = {
  observe(state, facts, { engine }) {
    const tick = engine.getState().currentTick;
    const npcs = engine.worldState?.getNpcs?.() ?? [];
    const boss = npcs.find((npc) => npc.id === bossActorId);
    if (boss && facts.privateInstance === undefined) facts.privateInstance = boss.npcTypeId === npcTypeIds.solo;
    if (boss && !boss.alive && facts.finisher === undefined) facts.finisher = engine.player?.()?.equipment?.weapon ?? null;

    // His hits on the player since the last tick.
    const history = engine.damageHistory ?? [];
    facts.historyIndex ??= 0;
    if (facts.historyIndex > history.length) facts.historyIndex = 0;
    for (; facts.historyIndex < history.length; facts.historyIndex++) {
      const hit = history[facts.historyIndex];
      if (hit.targetId !== "player" || hit.source !== his) continue;
      if (hit.attackType === "melee" && (hit.effectiveDamage ?? 0) > 0) facts.swipeDamage = true;
      if ((hit.attackType === "magic" || hit.attackType === "range") && hit.prayedCorrectly === false) facts.unprayed = true;
    }

    // His rats: each one seen alive, and the tick it is dead or gone.
    facts.ratsAlive ??= [];
    facts.ratDeaths ??= [];
    const alive = new Set(npcs.filter((npc) => npc.id.startsWith(ratPrefix) && npc.alive).map((npc) => npc.id));
    for (const id of facts.ratsAlive) if (!alive.has(id)) facts.ratDeaths.push(tick);
    facts.ratsAlive = [...alive];
    const deaths = facts.ratDeaths;
    if (deaths.length >= pestRats && deaths[deaths.length - 1] - deaths[deaths.length - pestRats] <= pestTicks) facts.pestControl = true;
  },
  judges: {
    "Sit Rat": {
      check: (run) => run.facts.privateInstance === true && isRatBoneWeapon(run.facts.finisher),
      failed: (run) => notPrivate(run) && "Not in a private instance (the set-up's solo lair).",
    },
    "Perfect Scurrius": {
      ...unless((run) => notPrivate(run) || avoidable(run), "You took avoidable damage."),
      failed: (run) => (notPrivate(run) ? "Not in a private instance (the set-up's solo lair)." : avoidable(run) && "You took avoidable damage."),
    },
    "Efficient Pest Control": { check: (run) => Boolean(run.facts.pestControl) },
  },
};
