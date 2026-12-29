// What draws the Archive Guardian: the default scene, with its sequences, its
// batteries' and its vines', the spot animations of its attacks, and the
// mushrooms as the map objects the game uses for them, each stage its own
// object and animation (from the encounter's snapshot). The ids are the game
// cache's and the recording's (ids.js).
import { buildScene } from "../shared/buildScene.js";
import { archiveGuardianKind, archiveGuardianMapSquare, bossActorId } from "./encounter.js";
import { npcTypeIds, seqIds, spotAnims, mushroomLocs, mushroomSeqs, bossStart, bossSize } from "./ids.js";
import { archiveGuardianAudio } from "./audio.js";

const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const mushroom = ({ tile: [x, y], stage }) => ({
  id: `archive-guardian-mushroom-${x}-${y}-${stage}`,
  meshId: `archive-guardian-mushroom-${x}-${y}-${stage}`,
  materialId: "osrs-npc",
  modelMatrix: identity,
  lifecycle: { kind: "sync" },
  classification: "groundDecal",
  data: { kind: "loc", locId: mushroomLocs[stage], modelType: 10, rotation: 0, localX: x, localY: y, level: 0, seqId: mushroomSeqs[stage] },
});
const floorObjects = () => ({
  consumeEvents() {},
  update({ state }) {
    return (state.encounter.state.mushrooms ?? []).map(mushroom);
  },
});

const bossClips = {
  wake: seqIds.wake,
  rocks: seqIds.rocks,
  slam: seqIds.slam,
  mushrooms: seqIds.mushrooms,
  beam: seqIds.hyperBeam,
  land: seqIds.land,
  rise: seqIds.rise,
  chase: seqIds.chase,
};

const renderConfig = {
  terrainMapSquare: archiveGuardianMapSquare,
  primaryNpc: { actorId: bossActorId, npcTypeId: npcTypeIds.flying, basePosition: bossStart, size: bossSize, deathSeqId: seqIds.death },
  createSceneObjectController: floorObjects,
  spotAnimIds: [...new Set(Object.values(spotAnims))],
  preloadNpcTypes: [
    { npcTypeId: npcTypeIds.dormant, idleSeqId: seqIds.dormant, attackClips: bossClips, deathSeqId: seqIds.death },
    { npcTypeId: npcTypeIds.flying, idleSeqId: seqIds.flyingIdle, attackClips: bossClips, deathSeqId: seqIds.death, bossDeathAnimationEnabled: true },
    { npcTypeId: npcTypeIds.grounded, idleSeqId: seqIds.groundedIdle, attackClips: bossClips, deathSeqId: seqIds.death, bossDeathAnimationEnabled: true },
    { npcTypeId: npcTypeIds.batteryInactive, idleSeqId: -1 },
    { npcTypeId: npcTypeIds.battery, idleSeqId: seqIds.batteryIdle, attackClips: { destroyed: seqIds.batteryDeath }, deathSeqId: seqIds.batteryDeath },
    { npcTypeId: npcTypeIds.batteryDestroyed, idleSeqId: -1 },
    { npcTypeId: npcTypeIds.vine, idleSeqId: seqIds.vineIdle, attackClips: { spawn: seqIds.vineSpawn, swipe: seqIds.vineSwipe, despawn: seqIds.vineDespawn } },
  ],
};

export const presentation = (BaseScene) => ({
  kind: archiveGuardianKind,
  renderConfig,
  sceneBuilder(context) {
    class ArchiveScene extends BaseScene {
      // The scene draws an NPC as the type it was first drawn as. The batteries come alive as the
      // fight starts (16661 to 16662: CACHE, the second model is their fire, and it plays 15024):
      // the old form is taken away and drawn again as the new (as Phosani's Nightmare's scene does).
      // The boss changes form too (flying, grounded): the animation it is in the middle of (its Hyper Beam, when its
      // shield breaks as it charges) goes on in the new form, which has the same models and animations, rather than
      // being cut off with the old one.
      syncNpcInstances(npcs, ...rest) {
        const { instanceRegistry, dyingInstances } = this.npcInstanceManager;
        const running = new Map();
        for (const npc of npcs ?? []) {
          if (!npc.alive) continue;
          const id = this.getNpcRenderInstanceId(npc.id);
          const drawn = instanceRegistry.get(id) ?? dyingInstances?.get(id)?.instance;
          if (!drawn || drawn.npcTypeId === npc.npcTypeId || !this.isNpcTypeLoaded(npc.npcTypeId)) continue;
          const track = drawn.animController?.primaryTrack;
          if (track && track.state !== "idle") running.set(id, track);
          this.npcInstanceManager.removeInstance(id);
        }
        const result = super.syncNpcInstances(npcs, ...rest);
        for (const [id, track] of running) {
          const controller = instanceRegistry.get(id)?.animController;
          if (controller) controller.primaryTrack = track;
        }
        return result;
      }
    }
    return buildScene(ArchiveScene, renderConfig, context);
  },
  audio: archiveGuardianAudio,
  // The player comes in south of it: the camera looks north, over his shoulder, far
  // enough back for the whole of it to show (it stands taller than Vorkath's 420 frames).
  defaultCamera: { yaw: 0, pitch: -40, zoom: 300 },
  presentation: {
    title: "Archive Guardian",
    tagline: "The Fractured Archive",
    blurb: "Its shield, the fall, the vines and mushrooms, the batteries, and the Hyper Beam.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Archive_Guardian",
    portrait: { npcTypeId: npcTypeIds.flying, framing: { yaw: -30, pitch: -12, focusHeight: 0.5, span: 0.8 } },
  },
});
