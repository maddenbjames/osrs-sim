// What the encounter picker (client/ui/encounterPicker.js) knows of an
// encounter beyond its descriptor: the section it is listed under and the
// other names players search it by. One line per kind of
// engine/encounterKinds.js; a kind without a line is listed under "Other".
// A kind that is not registered yet has no descriptor and no presentation,
// so its line gives its `title` and `description` too, and may give the
// `portrait` its picture is drawn from.
//
// This module imports nothing and holds no rule of the game.

// The sections, in the order the picker shows them.
export const encounterCategories = [
  { id: "raid", label: "Raids" },
  { id: "wave", label: "Waves" },
  { id: "dt2", label: "Desert Treasure II" },
  { id: "slayer", label: "Slayer" },
  { id: "boss", label: "Bosses" },
  { id: "gwd", label: "GWD" },
  { id: "wilderness", label: "Wilderness" },
  { id: "minigame", label: "Minigames" },
  { id: "other", label: "Other" },
];

export const encounterCatalog = {
  zebak: { category: "raid", aliases: ["toa", "tombs of amascut", "crocodile", "crondis"] },
  inferno: { category: "wave", aliases: ["zuk", "tzkal-zuk", "infernal cape", "jad"] },
  colosseum: { category: "wave", aliases: ["fortis", "colo", "waves", "minimus"] },
  sol_heredit: { category: "wave", aliases: ["fortis colosseum", "colo", "sol", "quiver"] },
  vardorvis: { category: "dt2", aliases: ["dt2", "vard", "awakened", "strangler", "forgotten four"] },
  duke_sucellus: { category: "dt2", aliases: ["dt2", "duke", "awakened", "forgotten four"] },
  leviathan: { category: "dt2", aliases: ["dt2", "levi", "awakened", "forgotten four"] },
  whisperer: { category: "dt2", aliases: ["dt2", "whisperer", "awakened", "forgotten four", "shadow realm"] },
  alchemical_hydra: { category: "slayer", aliases: ["hydra", "karuulm", "konar"] },
  araxxor: { category: "slayer", aliases: ["rax", "spider", "araxyte", "morytania"] },
  yama_p3: { category: "boss", aliases: ["yama", "contracts", "oathplate", "chasm of fire"] },
  yama_full: { category: "boss", aliases: ["yama", "judge of yama", "glyphs", "chasm of fire"] },
  doom_of_mokhaiotl: { category: "boss", aliases: ["doom", "delve", "mokhaiotl", "delves"] },
  scurrius: { category: "boss", aliases: ["rat", "rat king", "varrock sewers", "giant rat"] },
  maggot_king: { category: "boss", aliases: ["maggot"] },
  mad_angel: { category: "boss", aliases: ["angel", "golem", "ardeaglais", "wyrmscraig", "fallen from grace"] },
  vorkath: { category: "boss", aliases: ["vork", "dragon", "zombified spawn", "dragon slayer ii", "ungael"] },
  zulrah: { category: "boss", aliases: ["zulrah", "snake", "profit snake", "tanzanite", "magma"] },
  general_graardor: { category: "gwd", aliases: ["gwd", "god wars", "bandos", "graardor", "bando", "strongstack", "steelwill", "grimspike"] },
  corrupted_hunllef: { category: "minigame", aliases: ["gauntlet", "cg", "hunllef", "corrupted gauntlet", "prifddinas"] },
  sandbox: { category: "other", aliases: ["editor", "custom", "scenario", "build"] },
};
