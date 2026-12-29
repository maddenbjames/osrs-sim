// Signing in as a guest: POST /api/auth/guest {"name"}. The server makes the
// account, names it "Guest-" + the name and sets the session cookie; the
// client sends the name as typed, at most GUEST_NAME_MAX_CHARS.
//
//   signInAsGuest(name, fetchImpl?)
//     { user }                     201, or 409 (a session already) and then
//                                  the user of /api/auth/me
//     { error: "invalid_name" }    400: the server refused the name (or the body)
//     { error: "rate_limited" }    429
//     { error: "network" }         offline, a 5xx, or an answer that is not one
//
// It never throws. The user is the server's: { id, username,
// needs_display_name, providers, created_at, guest: true }.

// The server's names are at most 24 characters (protocol.js NAME_MAX_CHARS),
// and it adds "Guest-", 6 of them.
export const GUEST_NAME_MAX_CHARS = 18;

const isUser = (user) => user !== null && typeof user === "object" && !Array.isArray(user);

async function userOf(response) {
  try {
    const body = await response.json();
    return isUser(body?.user) ? { user: body.user } : { error: "network" };
  } catch {
    return { error: "network" };
  }
}

export async function signInAsGuest(name, fetchImpl = globalThis.fetch?.bind(globalThis)) {
  try {
    const response = await fetchImpl("/api/auth/guest", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-OpenScim-Client": "1" },
      credentials: "same-origin",
      body: JSON.stringify({ name }),
    });
    if (response.status === 201) return await userOf(response);
    if (response.status === 409) return await userOf(await fetchImpl("/api/auth/me", { credentials: "same-origin" }));
    if (response.status === 400) return { error: "invalid_name" };
    if (response.status === 429) return { error: "rate_limited" };
    return { error: "network" };
  } catch {
    return { error: "network" };
  }
}
