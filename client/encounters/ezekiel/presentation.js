// What draws Ezekiel: the default scene, with his sequences and his swords', and
// the spot animations of his attacks (on the tiles they strike, from the
// encounter's events). The ids are the game cache's and the recordings' (ids.js).
//
// His stun (pose 14692) and his last phase's stance (14696) are poses the game
// holds him in; the default scene keeps one stand animation for an NPC type, so
// here he plays the stun and the enrage and stands as before.
import { buildScene } from "../shared/buildScene.js";
import { ezekielKind, ezekielMapSquare, bossActorId } from "./encounter.js";
import { npcTypeIds, seqIds, spotAnims, fallenSwordDrops, lightningSwords, veeModels, bossStart, bossSize } from "./ids.js";
import { ezekielAudio } from "./audio.js";

const bossClips = {
  cleave: seqIds.cleave,
  special: seqIds.special,
  magic: seqIds.magic,
  stunned: seqIds.stunned,
  recover: seqIds.recover,
  strengthen: seqIds.strengthen,
  enrage: seqIds.enrage,
  walkToSide: seqIds.walk, // OBS (REC): as he goes to his side of the middle at his last phase
  stunnedPose: seqIds.stunnedPose,
  lastPhasePose: seqIds.lastPhasePose,
};
// His stand by the pose the encounter says he holds (its snapshot's pose).
const bossPoseClips = { stunned: "stunnedPose", lastPhase: "lastPhasePose" };
// The fixtures' clips are named by their animation (encounter.js: "drop14731", "risetip", "falltip"), and the poses
// they hold after it ("hold14732", "holdtip"), which the scene below makes each one's stand.
const fallenClips = Object.fromEntries(Object.values(fallenSwordDrops).flatMap(({ drop, hold }) => [["drop" + drop, drop], ["hold" + hold, hold]]));
const lightningClips = Object.fromEntries(Object.entries(lightningSwords).flatMap(([part, { rise, hold, fall }]) => [["rise" + part, rise], ["hold" + part, hold], ["fall" + part, fall]]));
// OBS (REC, 4 of 4): each of them holds a pose of its own (by its block, or its place in the V); one NPC type each,
// where the default scene keeps one stand animation a type. Its pose's clip, by its id (encounter.js).
const holdClipOf = (npcId) => {
  const fallen = /^ezekiel-fallen-sword-(\d+)-(\d+)$/.exec(npcId);
  if (fallen) return "hold" + fallenSwordDrops[fallen[1] + "," + fallen[2]]?.hold;
  const vee = /^ezekiel-lightning-sword-(tip|left|right)$/.exec(npcId);
  return vee ? "hold" + vee[1] : null;
};

// The V's sides are drawn as types of the scene's own (no NPC of the cache is one): the V's sword with the side's
// models (ids.js), as Araxxor's enraged body is (araxxor/presentation.js). The tip's are its type's own.
const veeTypes = { left: 1_000_000 + veeModels.left, right: 1_000_000 + veeModels.right };
const veeTypeOf = (npcId) => veeTypes[/^ezekiel-lightning-sword-(left|right)$/.exec(npcId)?.[1]];
function withVeeSides(npcModelLoader) {
  return Object.create(npcModelLoader, {
    loadNpcType: {
      value(npcTypeId) {
        const part = Object.keys(veeTypes).find((side) => veeTypes[side] === npcTypeId);
        if (!part) return npcModelLoader.loadNpcType(npcTypeId);
        const type = npcModelLoader.loadNpcType(npcTypeIds.lightningSword);
        return type && Object.assign(Object.create(Object.getPrototypeOf(type)), type, { modelIds: [veeModels[part]] });
      },
    },
  });
}
const lightningSwordClips = { idleSeqId: seqIds.lightningSword, attackClips: lightningClips };

// The dodge's animation (encounter.js), once for the tick it names, on the player (as Yama's jump, yama/presentation.js).
function playOnPlayer(compositor, animation) {
  if (!animation || compositor.playedOnPlayer === animation.tick + ":" + animation.seqId) return;
  const system = compositor.playerAnimationSystem;
  const seqType = system?.loadSeqType(animation.seqId);
  if (!seqType || !compositor.playerAnimController) return;
  compositor.playedOnPlayer = animation.tick + ":" + animation.seqId;
  const sequence = seqType.isSkeletalSeq() ? null : system.createSequenceFromSeqType(seqType);
  if (sequence) compositor.playerAnimController.triggerAttackWithSequence(sequence);
}

// A sword's timer (encounter.js): the renderer's timer bar (the Doom of Mokhaiotl's charge, filling) drawn as the
// game's videos show it, red over black and emptying. In the classic look: flat colours, the classic health bar's red
// (#ff0000, as the scene's own classic bars) over black, not the HD sprites; 50 x 5, by eye from the videos (thinner
// and a little narrower than the scene's other bars, 7 high).
const flat = (colour) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="60" height="5" preserveAspectRatio="none"><rect width="60" height="5" fill="${colour}"/></svg>`)}`;
const swordBar = { width: 50, height: 5, frontImage: flat("#ff0000"), backImage: flat("#000000") };
// A charged sword's charge bar (encounter.js), over its timer: the renderer's shield bar, yellow over black (WIKI:
// "yellow charge bar"), filling with its charge; 58 wide, to the timer's 50 as the recordings' 70 to 60.
const chargeBar = { width: 58, height: 5, frontImage: flat("#ffff00"), backImage: flat("#000000") };
function withSwordTimers(overlay) {
  const draw = overlay.npcOverheadsAndBars.bind(overlay);
  overlay.npcOverheadsAndBars = (frame, ...rest) => {
    const result = draw(frame, ...rest);
    for (const bar of frame.timerBars ?? []) {
      if (bar.key?.startsWith("npc-chargebar-ezekiel-sword-")) Object.assign(bar, swordBar, { ratio: 1 - bar.ratio });
      else if (bar.key?.startsWith("npc-shieldbar-ezekiel-sword-")) Object.assign(bar, chargeBar);
    }
    return result;
  };
  overlay.ezekielSwordTimers = true;
}

const renderConfig = {
  terrainMapSquare: ezekielMapSquare,
  primaryNpc: { actorId: bossActorId, npcTypeId: npcTypeIds.ezekiel, basePosition: bossStart, size: bossSize, deathSeqId: seqIds.death },
  spotAnimIds: [...new Set([spotAnims.special, spotAnims.magic, spotAnims.magicHit, ...spotAnims.star, spotAnims.cleave, ...spotAnims.enrage, ...spotAnims.lightning, ...Object.values(lightningSwords).map(({ struck }) => struck)])],
  preloadNpcTypes: [
    { npcTypeId: npcTypeIds.ezekiel, idleSeqId: seqIds.idle, walkSeqId: seqIds.walk, attackClips: bossClips, deathSeqId: seqIds.death, bossDeathAnimationEnabled: true },
    { npcTypeId: npcTypeIds.animatedSword, idleSeqId: seqIds.animatedSword },
    { npcTypeId: npcTypeIds.fallenSword, idleSeqId: seqIds.fallenSword, attackClips: fallenClips },
    { npcTypeId: npcTypeIds.lightningSword, ...lightningSwordClips },
    ...Object.values(veeTypes).map((npcTypeId) => ({ npcTypeId, ...lightningSwordClips })),
    { npcTypeId: npcTypeIds.sword, idleSeqId: seqIds.sword },
  ],
};

export const presentation = (BaseScene) => ({
  kind: ezekielKind,
  renderConfig,
  sceneBuilder(context) {
    class EzekielScene extends BaseScene {
      // A fixture drawn for the first time: its stand is the pose it holds (its animation set's idle), the animation it
      // comes with playing over it until it ends.
      loadNpcType(npcTypeId, npcModelLoader, ...rest) {
        return super.loadNpcType(npcTypeId, withVeeSides(npcModelLoader), ...rest);
      }
      syncNpcInstances(allNpcs, ...rest) {
        if (this.uiOverlayRenderer && !this.uiOverlayRenderer.ezekielSwordTimers) withSwordTimers(this.uiOverlayRenderer);
        const npcs = allNpcs?.map((npc) => {
          const type = veeTypeOf(npc.id);
          return type && this.isNpcTypeLoaded(type) ? { ...npc, npcTypeId: type } : npc;
        });
        const result = super.syncNpcInstances(npcs, ...rest);
        this.holdBossPose(rest[1]?.encounter?.state?.pose ?? null);
        playOnPlayer(this, rest[1]?.encounter?.state?.playerAnimation);
        for (const npc of npcs ?? []) {
          const clipName = holdClipOf(npc.id);
          if (!clipName) continue;
          const controller = this.npcInstanceManager.instanceRegistry.get(this.getNpcRenderInstanceId(npc.id))?.animController;
          const clip = controller?.animationSet?.attackClips?.[clipName];
          if (!clip || controller.animationSet.idle === clip) continue;
          controller.animationSet = { ...controller.animationSet, idle: clip };
          controller.baseTrack = controller.makeIdleTrack();
        }
        return result;
      }
      // OBS (REC): stunned he holds 14692 until he recovers, and from his enrage to his death 14696, not his stand.
      holdBossPose(pose) {
        const controller = this.npcInstanceManager.instanceRegistry.get(this.getNpcRenderInstanceId(bossActorId))?.animController;
        if (!controller?.animationSet) return;
        this.bossStand ??= controller.animationSet.idle;
        const clip = pose ? controller.animationSet.attackClips?.[bossPoseClips[pose]] : this.bossStand;
        if (!clip || controller.animationSet.idle === clip) return;
        controller.animationSet = { ...controller.animationSet, idle: clip };
        controller.baseTrack = controller.makeIdleTrack();
      }
    }
    return buildScene(EzekielScene, renderConfig, context);
  },
  audio: ezekielAudio,
  // The player comes in east of him (ids.js): the camera looks west, over his shoulder.
  defaultCamera: { yaw: 90, pitch: -40, zoom: 250 },
  presentation: {
    title: "Ezekiel",
    tagline: "The Fractured Archive",
    blurb: "His cleave, the Star Explosion, the Animated Swords to turn on him, and the lightning of the last 3 x 3.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Ezekiel",
    portrait: { npcTypeId: npcTypeIds.ezekiel, framing: { yaw: -30, pitch: -12, focusHeight: 0.5, span: 0.8 } },
  },
});
