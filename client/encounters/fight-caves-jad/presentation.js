// What draws TzTok-Jad's wave: the default scene over the Fight Caves' map
// square, with his sequences and his Yt-HurKot's, the spot animations of his
// attacks and heals, and his sounds (audio.js). The ids are the game cache's
// (ids.js).
import { buildScene } from "../shared/buildScene.js";
import { fightCavesJadAudio } from "./audio.js";
import { fightCavesJadKind, fightCavesJadMapSquare, jadActorId } from "./encounter.js";
import { npcTypeIds, seqIds, spotAnims, jadSpawns, jadSize } from "./ids.js";

const renderConfig = {
  terrainMapSquare: fightCavesJadMapSquare,
  // basePosition: where he is drawn before the simulation places him (his spawn is the set-up's).
  primaryNpc: { actorId: jadActorId, npcTypeId: npcTypeIds.jad, basePosition: jadSpawns.centre, size: jadSize, deathSeqId: seqIds.jadDeath },
  spotAnimIds: Object.values(spotAnims),
  preloadNpcTypes: [
    {
      npcTypeId: npcTypeIds.jad,
      idleSeqId: seqIds.jadIdle,
      walkSeqId: seqIds.jadWalk,
      attackClips: { magic: seqIds.jadMagic, range: seqIds.jadRange, melee: seqIds.jadMelee, defend: seqIds.jadDefend },
      deathSeqId: seqIds.jadDeath,
      bossDeathAnimationEnabled: true,
    },
    {
      npcTypeId: npcTypeIds.healer,
      idleSeqId: seqIds.healerIdle,
      walkSeqId: seqIds.healerWalk,
      attackClips: { attack: seqIds.healerAttack, heal: seqIds.healerHeal, defend: seqIds.healerDefend },
      deathSeqId: seqIds.healerDeath,
    },
  ],
};

export const presentation = (BaseScene) => ({
  kind: fightCavesJadKind,
  renderConfig,
  sceneBuilder: (context) => buildScene(BaseScene, renderConfig, context),
  // inferred: high over the cave, looking north, as the Inferno's camera does; to be tuned in the browser.
  defaultCamera: { yaw: 180, pitch: -55, zoom: 420 },
  audio: fightCavesJadAudio,
  presentation: {
    title: "TzTok-Jad",
    tagline: "TzHaar Fight Cave, wave 63",
    blurb: "Pray against his fireball and his rocks on every release, and keep his four Yt-HurKot off him below 150.",
    wikiUrl: "https://oldschool.runescape.wiki/w/TzTok-Jad",
    portrait: { npcTypeId: npcTypeIds.jad, framing: { yaw: -30, pitch: -12, focusHeight: 0.5, span: 0.8 } },
  },
});
