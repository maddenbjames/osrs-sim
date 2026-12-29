// Araxxor's own judges of his combat achievements (his descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). His 12 tasks are the wiki's (client/combatAchievements/tasks.js); the kill
// counts and the ten without leaving are judged by the shared judges, nine here.
// - Relaxxor: six eggs destroyed (WIKI, its page: "If Araxxor tried to spawn an egg before you destroy it, then it
//   does not count"): eggs that died ("araxxor-egg-", encounter.js), not those spoiled as they came to hatch;
// - Let it seep in: never immune to venom (WIKI, its page: "poison immunity will not disqualify"): the player's
//   poison value at -39 or below, where the engine keeps venom off (SimulationEngine.js, VENOM_IMMUNITY_THRESHOLD);
// - Araxyte Betrayal: three of the fight's araxytes, or Araxxor himself (WIKI, its page: "or even Araxxor himself"),
//   killed by an araxyte's hit (their types, encounter.js `ids.araxytes`), a Ruptura's blast as a rule.
// - the speed tasks, 4, 5 and 6 kills in 10:00: as many clean kills in a row in one visit, their ticks and his respawn
//   between each two (WIKI: Araxxor Speed-Runner, "This task includes Araxxor's respawn time (9 seconds)") within ten
//   minutes. inferred: here a kill's time is its fight's, from the fight's first tick, and what the player does
//   between two fights is not counted;
// - avoidable damage (WIKI: Perfect Araxxor): from him, damage on a style the player did not pray against (a 0 on the
//   prayer is forgiven: "not disqualified if the resulting hit is 0"); from the acidic and mirrorback araxytes, any
//   hit on a style not prayed against ("A hit of 0 without the proper protection prayer activated will still
//   disqualify"); and any hit of the acid pools, the acid ball, his cleave, a ruptura's explosion and the mirrorback's
//   reflection, as encounter.js names them;
// - Perfect Araxxor 2: that, and no attack of the player's on him while he is enraged (his snapshot's `enraged`).
//   inferred: an attack started counts, whether it lands or not;
// - Swimming in Venom: his tile never changes from the one he first stood on.
import { hitsExcept, unless, killsWithin } from "../../combatAchievements/judges.js";

const eggsToDestroy = 6; // WIKI: Relaxxor
const venomImmuneAt = -39; // SimulationEngine.js: venom is kept off below -38
const betrayals = 3; // WIKI: Araxyte Betrayal
const araxyteTypes = new Set([13671, 13673, 13675]); // encounter.js, ids.araxytes: mirrorback, ruptura, acidic
const isAraxyteOrHim = (id) => /^araxyte-\d+$/.test(id ?? "") || id === "araxxor";
const respawnTicks = 15; // WIKI (Araxxor Speed-Runner): 9 seconds, 15 ticks
const tenMinutes = 600; // WIKI: "in 10:00"

// His actor's id, as encounter.js gives it; not imported, as encounter.js imports this.
const bossActorId = "araxxor";
const prayable = ["Araxxor", "Acidic Araxyte", "Mirrorback Araxyte"];
const avoidable = (run) =>
  (run.hits.Araxxor?.unprayedDamaged ?? 0) > 0 ||
  (run.hits["Acidic Araxyte"]?.unprayed ?? 0) + (run.hits["Mirrorback Araxyte"]?.unprayed ?? 0) > 0 ||
  hitsExcept(run, [...prayable, "Ruptura Araxyte"]) > 0;

export const araxxorCombatAchievements = {
  observe(state, facts, { events, engine }) {
    if (state.enraged && events.some((event) => event.type === "attack_started" && event.sourceId === "player" && event.targetId === bossActorId)) facts.hitEnraged = true;
    const boss = engine.worldState?.getNpcs?.().find((npc) => npc.id === bossActorId);
    for (const event of events) if (event.type === "actor_died" && /^araxxor-egg-/.test(event.actorId ?? "")) facts.eggsDestroyed = (facts.eggsDestroyed ?? 0) + 1;
    if ((engine.player?.()?.poisonState?.poisonVarp ?? 0) <= venomImmuneAt) facts.venomImmune = true;
    const history = engine.damageHistory ?? [];
    if ((facts.historyIndex ?? 0) > history.length) facts.historyIndex = 0;
    for (facts.historyIndex ??= 0; facts.historyIndex < history.length; facts.historyIndex++) {
      const hit = history[facts.historyIndex];
      if (hit.hpAfter === 0 && (hit.hpBefore ?? 1) > 0 && isAraxyteOrHim(hit.targetId) && araxyteTypes.has(hit.sourceNpcTypeId)) {
        facts.betrayed ??= [];
        if (!facts.betrayed.includes(hit.targetId)) facts.betrayed.push(hit.targetId);
      }
    }
    if (boss?.position) {
      facts.bossTile ??= [...boss.position];
      if (boss.position[0] !== facts.bossTile[0] || boss.position[1] !== facts.bossTile[1]) facts.bossMoved = true;
    }
  },
  judges: {
    "Perfect Araxxor": unless(avoidable, "You took avoidable damage."),
    "Perfect Araxxor 2": unless((run) => avoidable(run) || Boolean(run.facts.hitEnraged), "You took avoidable damage or attacked Araxxor while enraged."),
    "Swimming in Venom": unless((run) => Boolean(run.facts.bossMoved), "Araxxor moved."),
    Relaxxor: { check: (run) => (run.facts.eggsDestroyed ?? 0) >= eggsToDestroy },
    "Let it seep in": unless((run) => Boolean(run.facts.venomImmune), "You were immune to venom."),
    "Araxyte Betrayal": { check: (run) => (run.facts.betrayed?.length ?? 0) >= betrayals },
    "Araxxor Speed-Trialist": killsWithin(4, tenMinutes, respawnTicks),
    "Araxxor Speed-Chaser": killsWithin(5, tenMinutes, respawnTicks),
    "Araxxor Speed-Runner": killsWithin(6, tenMinutes, respawnTicks),
  },
};
