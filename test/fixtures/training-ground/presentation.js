// What draws the fixture encounter: the default scene, with what it has to
// load. Registered by the tests only (register.mjs).
import { buildScene } from "/encounters/shared/buildScene.js";
import { trainingGroundKind, trainingGroundMapSquare, partnerNpcTypeId } from "./encounter.js";

// What the scene loads from the game cache. `attackClips` gives the animation
// of each clip id an "inferno_visual" tick event may name for this NPC type
// (the encounter emits one with clipId "attack" when the monster hits).
// One object of the fixture's own, drawn by the scene, with a menu its encounter gives it (`data.menu`): "Jump Gap"
// on hover, its option on a left click (a click on its tile) and in the right-click menu, with "Examine Gap"
// (test-scene-object-menus.mjs). On level 1, as Ocellus's rocks are: a scene object with a menu is picked on any
// level. The model is Yama's entrance flames (yama/fullFightData.js), which the cache of his arena has. A second, the
// ledge, stands the tile behind it from the camera (which looks south) and is listed first: the nearer of two under
// the cursor is the one picked, not the first listed.
export const gapTile = [31, 40];
export const ledgeTile = [31, 39];
const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const gap = {
  id: "training-ground-gap",
  meshId: "training-ground-gap",
  materialId: "osrs-npc",
  modelMatrix: identity,
  lifecycle: { kind: "sync" },
  classification: "sceneMesh",
  data: { kind: "loc", locId: 56264, modelType: 10, rotation: 0, localX: gapTile[0], localY: gapTile[1], level: 1, seqId: -1, menu: { name: "Gap", actions: ["Jump"] } },
};
const ledge = {
  ...gap,
  id: "training-ground-ledge",
  meshId: "training-ground-ledge",
  data: { ...gap.data, localX: ledgeTile[0], localY: ledgeTile[1], menu: { name: "Ledge", actions: ["Climb"] } },
};

const renderConfig = {
  terrainMapSquare: trainingGroundMapSquare,
  spotAnimIds: [],
  preloadNpcTypes: [{ npcTypeId: partnerNpcTypeId, idleSeqId: 7595, attackClips: { attack: 7597 }, deathSeqId: 7599 }],
  createSceneObjectController: () => ({ consumeEvents() {}, update: () => [ledge, gap] }),
};

// `BaseScene` is the scene class rendering.js hands every presentation. The
// fixture draws nothing of its own, so it takes the class as it is.
export const presentation = (BaseScene) => ({
  kind: trainingGroundKind,
  renderConfig,
  sceneBuilder: (context) => buildScene(BaseScene, renderConfig, context),
  defaultCamera: { yaw: 180, pitch: -55, zoom: 260 },
});
