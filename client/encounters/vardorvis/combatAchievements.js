// Vardorvis's own judges of his combat achievements (his descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). His 9 tasks are the wiki's (client/combatAchievements/tasks.js); the kill
// counts and the speed tasks are judged by the shared judges, two here. Not tracked yet: Budget Cutter (the gear's
// worth: there are no prices here).
// - avoidable damage (WIKI: Perfect Vardorvis): "a melee attack off-prayer", his own hits ("Vardorvis") that dealt
//   damage on a style the player did not pray against, and "all special attacks": damage from any hit
//   encounter.js names otherwise (his axes, heads, spikes, tendrils and bleed);
// - Perfect Vardorvis: 5 kills without it in one visit, not in a row (WIKI: "rather than having to do so 5 kills in
//   a row").
// - Axe Enthusiast (WIKI, its page: "after surviving for 3 minutes during his enrage phase, whilst never leaving the
//   central 25 tiles of the fight area"): his enrage from the tick his hitpoints are at a third or below (encounter.js,
//   `enrageHp`: 231, the awakened's 462), the kill at least 300 ticks after it, and the player on the 5 by 5 tiles
//   around the arena's centre (encounter.js: `centre`, 41,26) every tick of it. inferred: the 25 tiles are the 5 by 5
//   in the middle of his 11 by 11 floor, as the wiki's picture marks them, and "never leaving" is through his enrage.
import { hitsExcept, inOneVisitUnless } from "../../combatAchievements/judges.js";

// His actor's id and numbers, as encounter.js gives them; not imported, as encounter.js imports this.
const bossActorId = "vardorvis";
const enrageHp = { vardorvis: 231, vardorvis_awakened: 462 }; // WIKI: a third
const centre = [41, 26];
const enrageTicks = 300; // WIKI: "3 minutes", 300 ticks

const melee = "Vardorvis";
const avoidable = (run) => (run.hits[melee]?.unprayedDamaged ?? 0) > 0 || hitsExcept(run, [melee], "damaged") > 0;

export const vardorvisCombatAchievements = {
  observe(state, facts, { run, engine }) {
    const boss = engine.worldState?.getNpcs?.().find((npc) => npc.id === bossActorId);
    const tick = engine.getState().currentTick;
    if (boss && facts.enragedAt === undefined && boss.vitals.hp <= (enrageHp[run.variant] ?? enrageHp.vardorvis)) facts.enragedAt = tick;
    const position = engine.player?.()?.position;
    if (facts.enragedAt !== undefined && position && (Math.abs(position[0] - centre[0]) > 2 || Math.abs(position[1] - centre[1]) > 2)) facts.leftCentre = true;
  },
  judges: {
    "Perfect Vardorvis": inOneVisitUnless(5, avoidable, "You took avoidable damage."),
    "Axe Enthusiast": {
      check: (run) => run.facts.enragedAt !== undefined && !run.facts.leftCentre && run.killTick - run.facts.enragedAt >= enrageTicks,
      failed: (run) => Boolean(run.facts.leftCentre) && "You left the centre during his enrage.",
    },
  },
};
