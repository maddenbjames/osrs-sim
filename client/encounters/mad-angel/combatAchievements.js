// The Mad Angel's own judges of her combat achievements (her descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). Her 9 tasks are the wiki's (client/combatAchievements/tasks.js); the kill
// counts (Mad Angel Adept, Mad Angel Veteran) and the 15 without leaving (This Is Madness) are judged by the shared
// judges, six here.
// - Perfect Mad Angel (WIKI: "without taking any avoidable damage"): no damage from her specials: a cleave of her sweep,
//   the ball of light exploding, a smite. inferred: her standard attack is not avoidable (WIKI: Protect from Melee
//   leaves up to 5 of it), and a smite negated by the prayer on its tick (0) is avoided.
// - Mad Angel Speed-Runner (WIKI: "5 times within 10 minutes of first entering her arena"): the first 5 kills of a visit.
//   inferred: their fights' ticks, from each fight's first tick, her waking included; the wiki gives no respawn time,
//   and none is added.
// - The Pen Is Mightier (WIKI: "without equipping any weapon"; off-hands, thralls and spells allowed): no weapon worn at
//   any tick of the fight.
// - Dancing Queen (WIKI: "6 consecutive enhanced attacks by dodging the sweep attacks successfully during her enrage
//   phase", "at any point in the fight after she becomes enraged"; only a dodge to her side earns one, encounter.js):
//   six of the player's attacks on her in a row, after her enrage, each started with a dodge's reward earned (her
//   snapshot's `sideDodged` as the tick began). An attack on her without the reward starts the count again.
// - Smite Fight (WIKI: "3 consecutive enhanced attacks by successfully praying against the smite attacks during her
//   enrage phase"): the same, with a perfect prayer's reward (`maxHitEarned`), three in a row.
// - Juggling Act (WIKI: "attacking her between each bounce of the blast attack during her enrage phase"): a blast begun
//   after her enrage whose ball bounced back to her all three times (encounter.js, blast.throws), with an attack of
//   the player's on her between the first bounce and the second, and between the second and the third. inferred:
//   "between each bounce" as those two gaps; an attack on the tick of a bounce comes before it (the ball lands after
//   the player's move and attack, encounter.js landBall), so it counts for the gap that bounce closes.
import { tickSeconds } from "../../combatAchievements/runs.js";
import { unless } from "../../combatAchievements/judges.js";
import { spotAnims } from "./ids.js";

const bossActorId = "mad-angel"; // encounter.js; not imported, as encounter.js imports this
const specialHits = ["Sweep", "Exploding light", "Smite"]; // encounter.js, the sources it names
const firstKills = 5; // WIKI: Mad Angel Speed-Runner
const speedTicks = Math.floor((10 * 60) / tickSeconds + 1e-9); // WIKI: "within 10 minutes"
const dodgedInARow = 6; // WIKI: Dancing Queen
const smitesInARow = 3; // WIKI: Smite Fight
const bounces = 3; // WIKI, OBS: the ball bounced back three times (encounter.js, blast.throws)

export const madAngelCombatAchievements = {
  observe(state, facts, { events }) {
    const attacked = events.some((event) => event.type === "attack_started" && event.sourceId === "player" && event.targetId === bossActorId);
    const graphics = events.filter((event) => event.type === "inferno_visual").flatMap((event) => (event.graphics ?? []).map((graphic) => graphic.spotAnimId));

    // An attack on her, enraged: enhanced by the reward she had left at the end of the last tick, or not.
    if (attacked && state.enraged) {
      facts.dodgedInARow = facts.dodgeReady ? (facts.dodgedInARow ?? 0) + 1 : 0;
      facts.smitesInARow = facts.smiteReady ? (facts.smitesInARow ?? 0) + 1 : 0;
      facts.mostDodgedInARow = Math.max(facts.mostDodgedInARow ?? 0, facts.dodgedInARow);
      facts.mostSmitesInARow = Math.max(facts.mostSmitesInARow ?? 0, facts.smitesInARow);
    }
    facts.dodgeReady = Boolean(state.sideDodged);
    facts.smiteReady = Boolean(state.maxHitEarned);

    // Her blast: its bounces, and the player's attacks between them.
    const blast = state.special?.name === "blast" ? state.special.startedAt : null;
    if (blast !== null && facts.blast?.startedAt !== blast) facts.blast = { startedAt: blast, enraged: Boolean(state.enraged), bounces: 0, attacked: false, gaps: 0 };
    const juggle = facts.blast;
    if (!juggle || blast === null) return;
    if (attacked && juggle.bounces > 0) juggle.attacked = true;
    if (graphics.includes(spotAnims.bounce)) {
      if (juggle.bounces > 0 && juggle.attacked) juggle.gaps++;
      juggle.bounces++;
      juggle.attacked = false;
    }
    if (juggle.enraged && juggle.bounces === bounces && juggle.gaps === bounces - 1) facts.juggled = true;
  },
  judges: {
    "Perfect Mad Angel": unless((run) => specialHits.some((source) => (run.hits[source]?.damaged ?? 0) > 0), "You took avoidable damage."),
    "Mad Angel Speed-Runner": {
      check: (run, progress) => {
        const ticks = progress.killTicks ?? [];
        return ticks.length === firstKills && ticks.reduce((sum, each) => sum + each, 0) <= speedTicks;
      },
      target: (progress) => ({ current: Math.min(progress.killTicks?.length ?? 0, firstKills), of: firstKills }),
    },
    "The Pen Is Mightier": unless((run) => run.weapons.size > 0, "You equipped a weapon."),
    "Dancing Queen": { check: (run) => (run.facts.mostDodgedInARow ?? 0) >= dodgedInARow },
    "Smite Fight": { check: (run) => (run.facts.mostSmitesInARow ?? 0) >= smitesInARow },
    "Juggling Act": { check: (run) => Boolean(run.facts.juggled) },
  },
};
