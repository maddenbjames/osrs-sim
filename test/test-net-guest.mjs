// client/net/guest.js on a fake fetch: the request it makes, and what each
// answer of POST /api/auth/guest becomes. No server is involved.
import assert from "node:assert/strict";

import { GUEST_NAME_MAX_CHARS, signInAsGuest } from "../client/net/guest.js";

const USER = { id: "u9", username: "Guest-Lumby", needs_display_name: false, providers: [], created_at: "2026-11-28T12:00:00Z", guest: true };
const envelope = (code) => ({ error: { code, message: "x" } });

function fakeFetch(answers) {
  const calls = [];
  const fetch = async (path, options) => {
    calls.push({ path, options });
    const answer = answers[path];
    if (answer instanceof Error) throw answer;
    const [status, body] = answer;
    return { ok: status >= 200 && status < 300, status, json: async () => (typeof body === "string" ? JSON.parse(body) : body) };
  };
  return { fetch, calls };
}

assert.equal(GUEST_NAME_MAX_CHARS, 18);

{
  // 201: the user. The request: the name as typed, JSON, the client header, the cookie.
  const { fetch, calls } = fakeFetch({ "/api/auth/guest": [201, { user: USER }] });
  assert.deepEqual(await signInAsGuest("Lumby", fetch), { user: USER });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, "/api/auth/guest");
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[0].options.credentials, "same-origin");
  assert.deepEqual(calls[0].options.headers, { "Content-Type": "application/json", "X-OpenScim-Client": "1" });
  assert.deepEqual(JSON.parse(calls[0].options.body), { name: "Lumby" });
}
{
  // 409: signed in already; the user of /api/auth/me.
  const { fetch, calls } = fakeFetch({ "/api/auth/guest": [409, envelope("already_signed_in")], "/api/auth/me": [200, { user: USER }] });
  assert.deepEqual(await signInAsGuest("Lumby", fetch), { user: USER });
  assert.deepEqual(calls.map((call) => call.path), ["/api/auth/guest", "/api/auth/me"]);
  assert.equal(calls[1].options.credentials, "same-origin");
  // ... and /api/auth/me without a user, or failing.
  assert.deepEqual(await signInAsGuest("Lumby", fakeFetch({ "/api/auth/guest": [409, envelope("already_signed_in")], "/api/auth/me": [200, { user: null }] }).fetch), { error: "network" });
  assert.deepEqual(await signInAsGuest("Lumby", fakeFetch({ "/api/auth/guest": [409, {}], "/api/auth/me": new TypeError("Failed to fetch") }).fetch), { error: "network" });
}
{
  // The refusals.
  const answer = async (status, body) => signInAsGuest("x", fakeFetch({ "/api/auth/guest": [status, body] }).fetch);
  assert.deepEqual(await answer(400, envelope("invalid_display_name")), { error: "invalid_name" });
  assert.deepEqual(await answer(400, envelope("invalid_body")), { error: "invalid_name" });
  assert.deepEqual(await answer(429, envelope("rate_limited")), { error: "rate_limited" });
  for (const status of [500, 502, 503]) assert.deepEqual(await answer(status, "<html>"), { error: "network" }, String(status));
  // A 201 that is not a user: a static host's page, or a body without one.
  assert.deepEqual(await answer(201, "<!doctype html>"), { error: "network" });
  assert.deepEqual(await answer(201, { user: "x" }), { error: "network" });
  // Offline.
  assert.deepEqual(await signInAsGuest("x", fakeFetch({ "/api/auth/guest": new TypeError("Failed to fetch") }).fetch), { error: "network" });
  assert.deepEqual(await signInAsGuest("x", () => { throw new TypeError("no fetch"); }), { error: "network" });
}

console.log("ok");
