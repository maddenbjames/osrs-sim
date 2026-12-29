// The Clan Chat tab of the side panel: the site's clan (client/net/clanStore.js),
// its name, how many are online and who, guests included. Every signed-in
// player is in the one clan, "OpenScim".
//
// A React component written without JSX, because nothing compiles the
// modules; Grid.js renders it in the panel's switch, on desktop and mobile.
// Names are the server's, untrusted plain text: React text in a bdi each.
import React from "react";
import { getClanSnapshot, subscribeClan } from "../net/clanStore.js";
import { censorChat } from "../net/chatFilter.js";
import { lobbyLink, resumeSiteSession } from "../net/lobbyLink.js";

const { createElement: h, useSyncExternalStore } = React;

// WIKI (Clan): a clan has at most 500 members.
export const CLAN_MEMBERS_MAX = 500;

// Ours, not the game's: what the panel says when it has no members to show.
export const CLAN_PANEL_TEXTS = Object.freeze({
  signedOut: "Sign in or join as a guest in the lobby to chat.",
  connecting: "Connecting to the clan...",
  replaced: "OpenScim is open in another tab.",
  sessionEnded: "Your session has ended. Sign in again in the lobby to chat.",
  stopped: "The clan chat is not available.",
});

// The panel's own fonts and colours, those of the side panel's other
// views (Grid.js: the equipment stats' title, var(--native-label)).
const text = { fontFamily: '"RuneScape Plain 12", sans-serif', fontSize: 16, lineHeight: "16px", color: "var(--native-label)", textShadow: "1px 1px 0 #000" };
const title = { ...text, fontFamily: '"RuneScape Bold 12", sans-serif', textAlign: "center" };

function Notice({ message, children }) {
  return h("div", { style: { ...text, padding: "24px 12px", textAlign: "center", display: "flex", flexDirection: "column", gap: 10, alignItems: "center" } }, h("p", { style: { margin: 0 } }, message), children);
}

function status(clan) {
  if (clan.stopReason === "replaced") return "replaced";
  if (clan.stopReason === "session_ended") return "sessionEnded";
  if (clan.stopReason) return "stopped";
  if (!lobbyLink.siteActive) return "signedOut";
  if (clan.name === null) return "connecting";
  return null;
}

export function ClanPanel() {
  const clan = useSyncExternalStore(subscribeClan, getClanSnapshot);
  const state = status(clan);
  let body;
  if (state === "replaced") {
    body = h(Notice, { message: CLAN_PANEL_TEXTS.replaced }, h("button", { type: "button", className: "clan-panel__connect", onClick: () => resumeSiteSession() }, "Connect here"));
  } else if (state) {
    body = h(Notice, { message: CLAN_PANEL_TEXTS[state] });
  } else {
    body = h(
      "ul",
      { className: "game-panel-scroll clan-panel__members", "aria-label": "Members online", style: { flex: 1, margin: 0, padding: "2px 4px 2px 0", listStyle: "none", overflowY: "auto", overflowX: "hidden", borderTop: "1px solid var(--color-border)" } },
      clan.members.map((member) =>
        h(
          "li",
          { key: member.id, style: { ...text, padding: "1px 4px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", color: member.id === clan.you ? "#ffffff" : text.color }, "data-you": member.id === clan.you ? "true" : undefined },
          h("bdi", null, censorChat(member.name)),
          member.id === clan.you ? " (you)" : null,
        ),
      ),
    );
  }
  return h(
    "div",
    { "data-testid": "clan-panel", style: { width: 204, height: 275, position: "relative", display: "flex", flexDirection: "column", padding: "8px 10px", boxSizing: "border-box", gap: 6 } },
    h("div", { style: title }, h("bdi", null, clan.name ?? "OpenScim")),
    !state && h("div", { className: "clan-panel__count", style: { ...text, textAlign: "center" } }, `${clan.members.length} / ${CLAN_MEMBERS_MAX}`),
    body,
  );
}
