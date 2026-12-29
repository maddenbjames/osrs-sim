// Sol Heredit's own judges of the Fortis Colosseum's combat achievements (his descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). The Colosseum's 13 tasks are the wiki's (client/combatAchievements/
// tasks.js); his fight here is the Colosseum's last wave on its own, so the tasks of his fight are judged here, the
// waves' in client/encounters/colosseum/combatAchievements.js. inferred: a kill of his here stands for the Colosseum
// completed, as his wave ends it. Judged here:
// - Sportsmanship, Colosseum Grand Champion: his kills that counted, 1 and 10;
// - I Brought Mine Too: every attack of the player's with a spear, hasta or halberd (its name, client/data/
//   equipment.js);
// - Slow Dancing in the Sand: the player never running;
// - Perfect Footwork: no damage from his spear and shield (his own attacks, "SolHereditAttack" as
//   SolHereditEncounter.js names them), his grapple ("SolGrapple") or his triple attack ("SolTripleAttack");
// - Reinforcements: Bees II, Quartet and Solarflare II chosen (his snapshot's `modifiers`: bees and solarflare at
//   level 2 or more, quartet on).
// Not tracked yet: Showboating (the Fortis Salute emote).
import { kills, unless } from "../../combatAchievements/judges.js";
import { getItemName } from "../../data/equipment.js";

const footwork = ["SolHereditAttack", "SolGrapple", "SolTripleAttack"];
const isPolearm = (id) => /spear|hasta|halberd/i.test(getItemName(id) ?? "");

export const solHereditCombatAchievements = {
  observe(state, facts, { events }) {
    if (state.modifiers) facts.modifiers = { ...state.modifiers };
    for (const event of events) {
      if (event.type === "attack_started" && event.sourceId === "player" && (event.spellId || !isPolearm(event.weaponId))) facts.notPolearm = true;
    }
  },
  judges: {
    Sportsmanship: kills(1),
    "Colosseum Grand Champion": kills(10),
    "I Brought Mine Too": {
      check: (run) => run.attacks > 0 && !run.facts.notPolearm,
      failed: (run) => run.facts.notPolearm && "You attacked with something other than a spear, hasta or halberd.",
    },
    "Slow Dancing in the Sand": unless((run) => run.ran, "You ran."),
    "Perfect Footwork": unless((run) => footwork.some((source) => (run.hits[source]?.damaged ?? 0) > 0), "You took damage from his spear, shield, grapple or triple attack."),
    Reinforcements: {
      check: (run) => {
        const mods = run.facts.modifiers ?? {};
        return (mods.bees ?? 0) >= 2 && Boolean(mods.quartet) && (mods.solarflare ?? 0) >= 2;
      },
    },
  },
};
