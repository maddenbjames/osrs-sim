// The chat's word filter: a word of the lists below, in a chat line or a
// player's name, is shown as asterisks, one a character, so the chat can be
// shown on a stream. WIKI (Chat Interface, profanity filter): the game's
// client masks filtered words with asterisks; the lists here are ours.
//
//   censorChat(text)   the text with every filtered word masked; the rest as it was
//
// A word is a run of letters, digits and the look-alikes in LOOK_ALIKES. It is
// compared lower-case, look-alikes read as their letter ("$h1t" is "shit"), and
// for CONTAINS and STARTS also with a run of one letter read as one ("fuuuck").
// A word is masked whole when it
// contains one of CONTAINS, starts with one of STARTS, or is one of WHOLE
// (also with "s" or "es" after it).
//
// ponytail: a fixed list, always on, in this browser only; a setting to turn it
// off (the game has one) and the same check on the names the server accepts,
// if the maintainer asks.

const LOOK_ALIKES = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s", "!": "i" };

// Never part of a harmless word (masked inside "bullshit" too).
const CONTAINS = ["fuck", "shit", "cunt", "nigg", "fagg", "bitch", "whore", "wank", "asshole", "motherf"];
// At the start of a word only.
const STARTS = ["retard", "bastard", "dildo", "slut", "twat"];
// Whole words only: each is the start of a harmless one ("class", "dickens", "cocktail", "title").
const WHOLE = new Set([
  "ass", "dick", "cock", "fag", "kike", "spic", "chink", "tranny", "kys", "cum", "tit", "rape", "rapist",
  "gook", "coon", "dyke", "porn", "pussy", "nigga", "nigger",
]);

const WORD = /[\p{L}\p{N}@$!]+/gu;

function filtered(word) {
  const read = [...word.toLowerCase()].map((c) => LOOK_ALIKES[c] ?? c).join("");
  // CONTAINS and STARTS also against the word with its repeats read once ("fuuuck");
  // WHOLE only as written, or "ass" would be "as".
  const reads = [read, read.replace(/(.)\1+/g, "$1")];
  if (reads.some((r) => CONTAINS.some((part) => r.includes(part)) || STARTS.some((start) => r.startsWith(start)))) return true;
  return WHOLE.has(read) || WHOLE.has(read.replace(/s$/, "")) || WHOLE.has(read.replace(/es$/, ""));
}

export function censorChat(text) {
  if (typeof text !== "string" || text === "") return text;
  return text.replace(WORD, (word) => (filtered(word) ? "*".repeat([...word].length) : word));
}
