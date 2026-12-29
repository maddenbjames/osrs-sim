// The tooltip of an attack-style button in the Combat Options tab, as the
// game client shows it on hover: one bracketed line each for the stance, the
// attack type (melee only) and the skills the style trains, for example
// "(Aggressive)", "(Crush)", "(Strength XP)".
//
// Which skills each style trains: WIKI https://oldschool.runescape.wiki/w/Combat_Options
// (Controlled shares XP between Attack, Strength and Defence; Longrange splits
// it between the attack skill and Defence). The wording of the lines, such as
// "Shared XP" and the attack type left out for ranged and magic, is not on
// that page: OBS from the game client's combat tab ("(Aggressive) (Crush)
// (Strength XP)" on the Crimson kisten), the rest inferred from that format.

const MELEE_XP = {
  Accurate: ["Attack XP"],
  Aggressive: ["Strength XP"],
  Defensive: ["Defence XP"],
  Controlled: ["Shared XP"],
};

const MELEE_TYPES = new Set(["Stab", "Slash", "Crush"]);

// Returns the tooltip's lines, or an empty array for a style that has none
// (the unarmed "None" placeholder, and anything unknown).
export function combatStyleTooltipLines(style) {
  if (!style) return [];
  const { attackType, combatStyle } = style;
  if (MELEE_TYPES.has(attackType)) {
    const xp = MELEE_XP[combatStyle];
    if (!xp) return [];
    return [combatStyle, attackType, ...xp].map((text) => "(" + text + ")");
  }
  if (attackType === "Ranged" || attackType === "Magic") {
    // The autocast buttons ("Casting", "Defensive Casting") show a spell
    // rather than a style; they get no style tooltip here.
    if (!["Accurate", "Rapid", "Longrange"].includes(combatStyle)) return [];
    const skill = attackType === "Ranged" ? "Ranged XP" : "Magic XP";
    const xp = combatStyle === "Longrange" ? [skill, "Defence XP"] : [skill];
    return [combatStyle, ...xp].map((text) => "(" + text + ")");
  }
  return [];
}

// Pale yellow with black text, the client's tooltip for interface buttons.
// OBS: the client's combat tab (screenshot of the Crimson kisten's Pummel).
export const INTERFACE_TOOLTIP_STYLE = {
  background: "#ffffa0",
  border: "#000000",
  text: "#000000",
};

// The content for the shared tooltip (Grid.js bindTooltip), or null for none.
export function combatStyleTooltip(style) {
  const lines = combatStyleTooltipLines(style);
  if (lines.length === 0) return null;
  return {
    variant: "interface",
    lines: lines.map((text) => ({
      spans: [{ text, color: INTERFACE_TOOLTIP_STYLE.text }],
    })),
  };
}
