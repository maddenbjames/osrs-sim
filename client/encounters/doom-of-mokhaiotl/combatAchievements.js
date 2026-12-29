// The Doom of Mokhaiotl's own judges of his combat achievements (his descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). His 15 tasks are the wiki's (client/combatAchievements/tasks.js); seven are
// judged here, all of them. A fight here is one delve, chosen in the set-up (encounter.js), where the game's delve
// follows those before it: so a kill at a delve stands for reaching it. inferred: the tasks of a delve level count a
// kill at it or deeper. Or a fight is a run (encounter.js, runKey), on from its delve to delve 8: delve 1's room hands
// it to the room below, and the tracker keeps the two as one run (runs.js, continueRun). A kill at each delve of a
// run is not a kill of its own: the run's is delve 8's.
// - Doom Adept, Doom Veteran, It's Dark Down Here: a kill at delve 3, 8, 16 or deeper (his snapshot's `delve`);
// - Doom Crawler: a kill at delve 1 in less than 30 seconds;
// - Mokhaiotl Drift: a kill at delve 8 or deeper before his first burrow ends (his snapshot's `burrowed`, gone): that
//   delve's first, in a run.
// - Exposed Doom (WIKI: "during its Melee charge phase"): the kill within a tick of a melee punish, as the encounter
//   tells his death by a punish (encounter.js, the holy water): a melee attack of the player's at him started while
//   he charged for it (his snapshot the tick before: `charging`, neither shielded nor burrowed). A melee hit ends
//   the charge, so the kill is the punish's.
// - Mopping up (WIKI: "at least 8 acid splats in a single Volatile Earth special attack"): the acid pools the
//   earthen shield's centre clears as it walks (hazards.js, `walk`), counted while one shield stands. inferred: the
//   pools it clears are the special's; a punish's or the holy water's are not.
// - The tasks of levels 1 to 8 (WIKI: "Defeat the Doom of Mokhaiotl levels 1-8 ..."): a run from delve 1 (runsOf: the
//   first fight's first delve) whose kill is delve 8's, over all of its fights:
//   - Doom Chaser, Doom Racer: in less than 10:00 and 7:15 (runKillTicks: from delve 1's start).
//   - Grub Patrol: no larva absorbed: none reached him ("Demonic larva", hazards.js, Larvae.reach).
//   - Perfect Doom (WIKI: "without taking any damage from the boss, letting any grubs be absorbed, or stepping in acid
//     blood"; its page: a larva's explosion counts): no damage at all. inferred: all the damage in his room is his.
//   - Mine's Better: a shield worn every tick.
//   - The Praying Mantis: the prayer points never up from one tick to the next (a potion, the holy water, any way).
//   - Duel of Mokhaiotl (WIKI: "only damaging the boss with one-handed melee attacks"): every attack of the player's
//     that damages him melee with a weapon that is not two-handed (isTwoHanded, data/equipment.js; or none), the weapon
//     the attack started with; a miss or a 0 of another is no fail. inferred: the player's attacks; a thrall's or a
//     recoil's are not the player's.
//   - Darkness Is Your Ally?: no demonbane weapon equipped (the engine's demonbane weapons, isDemonbaneAttack).
import { killTicks, ticksUnder, runsOf, runKillTicks, runElapsedTicks } from "../../combatAchievements/runs.js";
import { isDemonbaneAttack } from "../../engine/playerAttack/formula.js";
import { getEquipmentDefinition } from "../../data/equipment.js";

const bossActorId = "doom"; // encounter.js's; not imported, as encounter.js imports this
const shieldNpcId = "doom-earthen-shield"; // hazards.js
const mostPools = 8; // WIKI: Mopping up, "at least 8"
const key = ([x, y]) => `${x},${y}`;

// An attack (attack_started) other than melee with a weapon that is not two-handed (isTwoHanded, data/equipment.js), or none.
const notOneHandedMelee = (event) => event.style !== "melee" || (event.weaponId !== undefined && event.weaponId !== null && getEquipmentDefinition(event.weaponId)?.isTwoHanded === true);

const atDelve = (level) => ({ check: (run) => (run.facts.delve ?? 0) >= level });

// The tasks of levels 1 to 8: the run began at delve 1 and its kill is delve 8's.
const wholeRun = (run) => runsOf(run)[0].facts.firstDelve === 1 && Boolean(run.facts.run) && run.facts.delve === 8;
// Whether any fight of the run saw `fact`.
const anyFact = (run, fact) => runsOf(run).some((each) => Boolean(each.facts[fact]));
const larvaeAbsorbed = (run) => runsOf(run).some((each) => (each.hits["Demonic larva"]?.count ?? 0) > 0);
const damaged = (run) => runsOf(run).some((each) => Object.values(each.hits).some((seen) => seen.damaged > 0));
// A task of the whole run, met unless `happened`; failed as it happens, in a run from delve 1.
const wholeRunUnless = (happened, reason) => ({
  check: (run) => wholeRun(run) && !happened(run),
  failed: (run) => runsOf(run)[0].facts.firstDelve === 1 && Boolean(run.facts.run) && happened(run) && reason,
});
const wholeRunIn = (seconds, reason) => ({
  check: (run) => wholeRun(run) && runKillTicks(run) <= ticksUnder(seconds),
  failed: (run) => runsOf(run)[0].facts.firstDelve === 1 && Boolean(run.facts.run) && runElapsedTicks(run) > ticksUnder(seconds) && reason,
});

export const doomOfMokhaiotlCombatAchievements = {
  observe(state, facts, { events = [], engine } = {}) {
    // A new delve of a run: what is of one delve starts again (his first burrow, a punish).
    if (state.delve && facts.delve !== undefined && state.delve !== facts.delve) facts.burrowing = facts.burrowEnded = facts.punishTick = undefined;
    if (state.delve) facts.delve = state.delve;
    facts.firstDelve ??= state.delve;
    if (state.run) facts.run = true;
    const player = engine?.player?.();
    if (player) {
      const equipment = player.equipment ?? {};
      if (!equipment.shield) facts.noShield = true;
      if (equipment.weapon !== undefined && isDemonbaneAttack({ weaponId: equipment.weapon })) facts.demonbane = true;
      const prayer = player.prayerState?.points;
      if (prayer !== undefined && facts.lastPrayer !== undefined && prayer > facts.lastPrayer) facts.prayerRestored = true;
      facts.lastPrayer = prayer;
    }
    const tick = engine?.getState?.().currentTick;
    for (const event of events) {
      if (event.type === "attack_started" && event.sourceId === "player" && event.targetId === bossActorId && event.attackKind?.startsWith("melee") && facts.meleeCharge) facts.punishTick = tick;
      // Duel of Mokhaiotl: each attack of the player's at him that is not one-handed melee (its weapon as it started,
      // the event's), kept until its hit lands (impactDelayTicks).
      if (event.type === "attack_started" && event.sourceId === "player" && event.targetId === bossActorId && notOneHandedMelee(event)) {
        (facts.otherAttacks ??= []).push({ lands: tick + (event.impactDelayTicks ?? 0), attackKind: event.attackKind });
      }
    }
    // WIKI: "only damaging the boss with one-handed melee attacks": such an attack fails it when its hit on him does
    // damage, not on a miss or a 0. A hit (hit_applied) names no source: it is the attack's that lands on its tick
    // with its attackKind. inferred: a thrall's hit of the same kind on that tick, the player's missing, counts too.
    if (facts.otherAttacks?.length) {
      const damaging = events.filter((event) => event.type === "hit_applied" && event.targetId === bossActorId && event.damage > 0);
      if (facts.otherAttacks.some((attack) => attack.lands === tick && damaging.some((hit) => hit.attackKind === attack.attackKind))) facts.notOneHandedMelee = true;
      facts.otherAttacks = facts.otherAttacks.filter((attack) => attack.lands > tick);
    }
    facts.meleeCharge = Boolean(state.charging && !state.burrowed && state.shieldPoints == null);
    // The earthen shield: the pools gone from the tiles its centre has stood on.
    const acid = new Set((state.acid ?? []).map(key));
    const shield = engine?.worldState?.getNpcs?.().find((npc) => npc.id === shieldNpcId && npc.alive !== false);
    for (const tile of facts.lastAcid ?? []) if (!acid.has(tile) && facts.shieldCentres?.includes(tile)) facts.poolsCleared = (facts.poolsCleared ?? 0) + 1;
    facts.mostPoolsCleared = Math.max(facts.mostPoolsCleared ?? 0, facts.poolsCleared ?? 0);
    if (shield) (facts.shieldCentres ??= []).push(key([shield.position[0] + 1, shield.position[1] + 1]));
    else facts.shieldCentres = facts.poolsCleared = undefined;
    facts.lastAcid = [...acid];
    if (state.burrowed) facts.burrowing = true;
    else if (facts.burrowing) facts.burrowEnded = true;
  },
  judges: {
    "Doom Adept": atDelve(3),
    "Doom Veteran": atDelve(8),
    "It's Dark Down Here": atDelve(16),
    "Doom Crawler": { check: (run) => run.facts.delve === 1 && killTicks(run) <= ticksUnder(30) }, // WIKI: Doom Crawler, "less than 30 seconds"
    "Exposed Doom": { check: (run) => run.facts.punishTick !== undefined && run.killTick - run.facts.punishTick <= 1 },
    "Mopping up": { check: (run) => (run.facts.mostPoolsCleared ?? 0) >= mostPools },
    "Mokhaiotl Drift": { check: (run) => (run.facts.delve ?? 0) >= 8 && !run.facts.burrowEnded },
    "Doom Chaser": wholeRunIn(10 * 60, "Delves 1 to 8 took 10 minutes."), // WIKI: "in less than 10:00"
    "Doom Racer": wholeRunIn(7 * 60 + 15, "Delves 1 to 8 took 7:15."), // WIKI: "in less than 7:15"
    "Grub Patrol": wholeRunUnless(larvaeAbsorbed, "A grub was absorbed."),
    "Perfect Doom": wholeRunUnless((run) => damaged(run) || larvaeAbsorbed(run), "You took damage, or a grub was absorbed."),
    "Mine's Better": wholeRunUnless((run) => anyFact(run, "noShield"), "You were not wearing a shield."),
    "The Praying Mantis": wholeRunUnless((run) => anyFact(run, "prayerRestored"), "You restored prayer points."),
    "Duel of Mokhaiotl": wholeRunUnless((run) => anyFact(run, "notOneHandedMelee"), "You attacked other than with a one-handed melee weapon."),
    "Darkness Is Your Ally?": wholeRunUnless((run) => anyFact(run, "demonbane"), "You equipped a demonbane weapon."),
  },
};
