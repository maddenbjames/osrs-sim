// The Inferno: what the registry has of it (encounters/registry.js says what
// a definition holds). "zuk" was a kind of its own once: it is the Inferno
// started at wave 69.
import { infernoMapSquare, infernoMapSquareOffsets, infernoExcludedStaticLocIds, infernoPlayerStart } from "./constants.js";
import { infernoStartWaveKey, getInfernoSetup, buildInfernoControls } from "./controls.js";
import { InfernoEncounter } from "./InfernoEncounter.js";
import { infernoPillarDynamicLocs } from "./pillars.js";
import { infernoCombatAchievements } from "./combatAchievements.js";

export const definition = {
  kind: "inferno",
  factory: function (options) {
    const optionKeys = Object.keys(options ?? {});
    if (optionKeys.length > 0) {
      throw new TypeError(
        `Encounter 'inferno' accepts no constructor options; got: ${optionKeys.join(", ")}`,
      );
    }
    return new InfernoEncounter();
  },
  enableIntro: true,
  descriptor: {
    kind: "inferno",
    displayName: "The Inferno",
    description:
      "Start from any wave. Each cleared wave leads straight into the next, through to TzKal-Zuk at wave 69.",
    // The texts of the page for search engines (client/seo/routes.js).
    seo: {
      summary: "Practice the Inferno, waves 1 to 68 and TzKal-Zuk.",
      title: "OSRS Inferno Simulator",
      description: "Practice the Inferno in your browser, from any wave through TzKal-Zuk on wave 69. Pick a start wave, choose your pillars and retry a wave as often as you need.",
      h1: "Inferno Simulator",
      intro: "The Inferno is a wave-based minigame in OSRS. This sim covers waves 1 to 68 and TzKal-Zuk on wave 69: pick a start wave, choose which pillars are still standing, and retry any wave with the same or a new spawn layout.",
      keywords: ["OSRS Inferno", "Inferno simulator", "Inferno practice", "Inferno waves", "TzKal-Zuk simulator", "OSRS Zuk", "Inferno wave 69"],
    },
    mapSquare: infernoMapSquare,
    mapSquareOffsets: infernoMapSquareOffsets,
    playerStart: [...infernoPlayerStart],
    loadsMapLocs: true,
    isWorkInProgress: true,
    collision: {
      mode: "auto",
      seed: [...infernoPlayerStart],
      dynamicLocs: infernoPillarDynamicLocs,
      excludedStaticLocIds: infernoExcludedStaticLocIds,
    },
    victory: {
      eyebrow: "Triumphant",
      title: "VICTORY",
      narrative: "TZKAL-ZUK DEFEATED",
      accent: "gold",
    },
    // Its own judges of its combat achievements (client/combatAchievements/tracker.js).
    combatAchievements: infernoCombatAchievements,
  },
  controls: buildInfernoControls(),
  retiredEntries: {
    zuk: {
      [infernoStartWaveKey]: "69",
    },
  },
  countdownMovement: (mechanics) => getInfernoSetup(mechanics).startWave !== 69,
};
// Last of those that have a place: a new fight stands before the Inferno unless it says otherwise.
export const order = 100;
