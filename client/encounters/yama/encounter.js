// Yama: what the registry has of him (encounters/registry.js says what a
// definition holds). Two encounters: phase 3, where each contract is a variant
// kind with a factory and controls of its own, and the whole fight from the
// challenge on (YamaFullEncounter.js).
import {
  divineSeveranceContract,
  forfeitBreathContract,
  sensoryCloudingContract,
  bloodiedBlowsContract,
  glyphicAttenuationContract,
  yamaContractVariants,
  noContract,
} from "./contracts.js";
import { buildYamaControls } from "./controls.js";
import { YamaEncounter } from "./YamaEncounter.js";
import { YamaFullEncounter, yamaFullControls, yamaFullKindOf, buildYamaFullControls } from "./YamaFullEncounter.js";
import { yamaFullKind } from "./fullFightData.js";
import { yamaFullLoadouts } from "./loadouts.js";
import { yamaCombatAchievements } from "./combatAchievements.js";
import { isYamaRecording, readYamaTakeover } from "./takeover.js";

const definition = {
  kind: "yama_p3",
  slug: "yama",
  factory: () => new YamaEncounter(),
  enableIntro: true,
  descriptor: {
    kind: "yama_p3",
    displayName: "Yama - Phase 3",
    description: "The Yama boss encounter",
    // The texts of the page for search engines (client/seo/routes.js).
    seo: {
      name: "Yama",
      summary: "Practice the Yama Phase 3 fight and its contracts.",
      breadcrumb: "Yama (P3)",
      title: "OSRS Yama Simulator",
      description: "Practice Yama in your browser, then take him on confidently in the real game. The base fight and five sigil contracts are live now.",
      h1: "OSRS Yama Boss Simulator",
      intro: "Yama is a demon boss in OSRS, found in his domain at the bottom of the Chasm of Fire. This sim covers the Phase 3 fight so you can learn it before doing it for real.",
      keywords: ["OSRS Yama", "Yama P3", "Yama Phase 3", "OSRS Yama simulator", "Yama solver", "Yama practice", "OSRS Yama strategy", "Yama contracts"],
    },
    mapSquare: {
      x: 23,
      y: 157,
    },
    playerStart: [31, 37],
    loadsMapLocs: true,
    variants: yamaContractVariants,
    variantLabel: "Contract",
    collision: {
      mode: "auto",
      seed: [32, 30],
    },
    victory: {
      eyebrow: "Triumphant",
      title: "VICTORY",
      narrative: "YAMA DEFEATED",
      accent: "blood",
    },
  },
  variantFactories: {
    yama_p3_divine: () => new YamaEncounter(divineSeveranceContract),
    yama_p3_forfeit_breath: () => new YamaEncounter(forfeitBreathContract),
    yama_p3_sensory: () => new YamaEncounter(sensoryCloudingContract),
    yama_p3_bloodied: () => new YamaEncounter(bloodiedBlowsContract),
    yama_p3_glyphic: () => new YamaEncounter(glyphicAttenuationContract),
  },
  controls: buildYamaControls(),
  variantControls: {
    yama_p3_divine: buildYamaControls(divineSeveranceContract),
    yama_p3_forfeit_breath: buildYamaControls(forfeitBreathContract),
    yama_p3_sensory: buildYamaControls(sensoryCloudingContract),
    yama_p3_bloodied: buildYamaControls(bloodiedBlowsContract),
    yama_p3_glyphic: buildYamaControls(glyphicAttenuationContract),
  },
};
// The whole fight's contracts: those whose first two phases are recorded (YamaFullEncounter, `this.early`).
const fullContracts = [forfeitBreathContract];
const fullVariants = [
  { ...yamaContractVariants[0], encounterKind: yamaFullKind, subtitle: "The whole Yama encounter.", presetsKey: yamaFullKind },
  ...fullContracts.map((contract) => ({ ...yamaContractVariants.find((variant) => variant.id === contract.contractId), encounterKind: yamaFullKindOf(contract), presetsKey: yamaFullKind })),
];
const fullDefinition = {
  kind: yamaFullKind,
  factory: (options) => new YamaFullEncounter(noContract, options?.takeover),
  descriptor: {
    kind: yamaFullKind,
    displayName: "Yama - Full Fight",
    description: "Challenge Yama on his throne: phases 1 and 2, his Judge, then phase 3",
    isWorkInProgress: true,
    mapSquare: definition.descriptor.mapSquare,
    playerStart: [32, 37],
    loadsMapLocs: true,
    // He waits on his throne: there is nothing to count down to.
    fightStartCountdown: false,
    collision: definition.descriptor.collision,
    victory: definition.descriptor.victory,
    loadouts: yamaFullLoadouts,
    variants: fullVariants,
    variantLabel: "Contract",
    // His own judges of his combat achievements, in the whole fight (client/combatAchievements/tracker.js).
    combatAchievements: yamaCombatAchievements,
  },
  controls: yamaFullControls,
  // WIKI (Yama/Strategies): "Yama can be fought solo or with another player."
  players: { min: 1, max: 2 },
  // WIKI (Yama, Contracts): the sigil contracts, Forfeit Breath among them: "Challenger must be alone."
  variantPlayers: Object.fromEntries(fullContracts.map((contract) => [yamaFullKindOf(contract), { min: 1, max: 1 }])),
  variantFactories: Object.fromEntries(fullContracts.map((contract) => [yamaFullKindOf(contract), () => new YamaFullEncounter(contract)])),
  variantControls: Object.fromEntries(fullContracts.map((contract) => [yamaFullKindOf(contract), buildYamaFullControls(contract)])),
  // A run that takes over a game recording of the whole fight without a contract, one player's (engine/recordingTakeover.js).
  recordingTakeover: {
    kindOf: (observation) => (isYamaRecording(observation) ? yamaFullKind : null),
    read: (observation, { toLocal, recording }) => readYamaTakeover(observation, { toLocal, recording }),
  },
};
export const definitions = [definition, fullDefinition];
export const order = 30;
