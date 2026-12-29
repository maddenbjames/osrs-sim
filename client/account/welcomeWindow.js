// The welcome: the window the lobby shows a signed-out player when the
// server offers sign-in. Two ways in: Discord or GitHub (each that the server
// offers), which keeps the account's progress, or a guest name ("Guest-<name>" on the server,
// client/net/guest.js). It has no close: when the server cannot be reached
// or refuses for a while, "Continue without an account" lets the player on.
//
// A React component written without JSX, because nothing compiles the
// modules. application.js renders it from a few lines of its own (as it
// does the encounter picker, client/ui/encounterPicker.js), which keep what
// lives in the bundle: when it shows, the stack of windows Escape stops at,
// and the account's context.
//
//   overlayProps, cardProps, cardRef   what the bundle's windows put on their
//                                      backdrop and card
//   providers                          the account context's: "discord", "github"
//   signIn(provider)                   the account context's: the provider's page
//   setUser(user)                    the account context's: the guest, signed in
//   onContinue()                       close it for this page load
//   joinAsGuest(name)                  signInAsGuest; replaced in tests
import React from "react";
import { GUEST_NAME_MAX_CHARS, signInAsGuest } from "../net/guest.js";
import { ENCOUNTER_PICKER_STYLES } from "../ui/encounterPicker.js";

const { createElement: h, useEffect, useRef, useState } = React;

// Ours: what a refused guest name says.
export const WELCOME_ERRORS = Object.freeze({
  invalid_name: "That name can't be used.",
  rate_limited: "Too many tries, wait a minute.",
  network: "Can't reach the server.",
});

const FOCUSABLE = "button:not([disabled]), input:not([disabled]), a[href]";

// The sign-in buttons, in this order, for each provider the server offers.
const PROVIDER_LABELS = [
  ["discord", "Sign in with Discord"],
  ["github", "Sign in with GitHub"],
];

export function WelcomeWindow({ overlayProps, cardProps, cardRef, providers = [], signIn, setUser, onContinue, joinAsGuest = signInAsGuest }) {
  const [name, setName] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const firstRef = useRef(null);
  useEffect(() => firstRef.current?.focus(), []);
  const offered = PROVIDER_LABELS.filter(([provider]) => providers.includes(provider));

  const startSignIn = (provider) => {
    setError(null);
    Promise.resolve()
      .then(() => signIn(provider))
      .then((result) => result?.error && setError("network"))
      .catch(() => setError("network"));
  };
  const join = async (event) => {
    event.preventDefault();
    if (busy || name.trim() === "") return;
    setBusy(true);
    setError(null);
    const result = await joinAsGuest(name);
    setBusy(false);
    if (result?.user) setUser(result.user);
    else setError(WELCOME_ERRORS[result?.error] ? result.error : "network");
  };
  // Tab and Shift+Tab go round the window's own controls; the page's own Tab
  // (which takes the focus off any control, for the game's keys) is not told.
  const onKeyDown = (event) => {
    if (event.key !== "Tab") return;
    event.stopPropagation();
    const focusable = [...(cardRef.current?.querySelectorAll(FOCUSABLE) ?? [])];
    if (!focusable.length) return;
    const first = focusable[0], last = focusable.at(-1);
    const inside = focusable.includes(document.activeElement);
    if (event.shiftKey ? !inside || document.activeElement === first : !inside || document.activeElement === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  };

  return h(
    "div",
    { className: "ep-overlay", ...overlayProps },
    h("style", null, ENCOUNTER_PICKER_STYLES),
    h("div", { className: "ep-backdrop" }),
    h(
      "div",
      {
        className: "ep centered-modal-snap welcome-window",
        ...cardProps,
        ref: cardRef,
        role: "dialog",
        "aria-modal": "true",
        "aria-labelledby": "welcome-window-title",
        onKeyDown,
        style: { width: 440, height: "auto", gridTemplateRows: "auto auto auto" },
      },
      h("header", { className: "ep-head" }, h("h2", { id: "welcome-window-title" }, "Welcome to OpenScim")),
      h(
        "div",
        { style: { padding: "16px 20px 4px", display: "flex", flexDirection: "column", gap: 10 } },
        ...offered.map(([provider, label], i) =>
          h("button", { key: provider, ref: i === 0 ? firstRef : undefined, type: "button", className: "osrs-btn osrs-btn--primary ep-fight", style: { minHeight: 44 }, onClick: () => startSignIn(provider) }, label),
        ),
        h("p", { className: "ep-tagline", style: { margin: 0 } }, "Saves your account progress."),
        h("p", { className: "ep-label", style: { margin: "10px 0 0" } }, "Or play as a guest"),
        h(
          "form",
          { onSubmit: join, style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 } },
          h(
            "label",
            { style: { display: "flex", alignItems: "center", gap: 6, flex: "1 1 220px" } },
            h("span", { "aria-hidden": "true" }, "Guest-"),
            h("input", {
              className: "ep-search",
              type: "text",
              name: "guest-name",
              "aria-label": "Guest name, after Guest-",
              maxLength: GUEST_NAME_MAX_CHARS,
              autoComplete: "off",
              spellCheck: false,
              value: name,
              onChange: (event) => setName(event.target.value),
              style: { flex: 1, minWidth: 0, maxWidth: "none" },
            }),
          ),
          h("span", { className: "ep-tagline", "aria-hidden": "true" }, `${name.length} / ${GUEST_NAME_MAX_CHARS}`),
          h("button", { type: "submit", className: "osrs-btn osrs-btn--default", disabled: busy || name.trim() === "" }, "Join as guest"),
        ),
        h("p", { className: "ep-text welcome-window__error", role: "status", "aria-live": "polite", style: { margin: 0, minHeight: 20, color: "var(--color-warning, #dc8f44)" } }, error ? WELCOME_ERRORS[error] : ""),
      ),
      h(
        "div",
        { className: "ep-actions", style: { justifyContent: "flex-end", minHeight: 20, padding: "8px 20px 14px", borderTop: 0 } },
        (error === "network" || error === "rate_limited") && h("button", { type: "button", className: "login-text-link", onClick: onContinue }, "Continue without an account"),
      ),
    ),
  );
}
