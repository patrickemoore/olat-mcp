/**
 * When to send the OLAT session again, and sending it.
 *
 * OLAT allows one signed-in session per person: every new sign-in, in any browser or on a
 * phone, ends the one before it, including the copy the Worker holds. So the extension sends
 * the session whenever OLAT's session cookie holds a value the Worker has not had yet.
 */

import { connect } from "./connect.js";
import { OLAT_HOST } from "./session.js";

export const SESSION_COOKIE = "JSESSIONID";
const BADGES = { connected: "", "signed-out": "!", unpaired: "?", error: "×" };

/** @param {{ name: string, domain: string }} cookie */
function isSessionCookie(cookie) {
  return cookie.name === SESSION_COOKIE && cookie.domain.replace(/^\./, "") === OLAT_HOST;
}

/**
 * The value of OLAT's session cookie, or "" when there is none.
 * @param {readonly import("./session.js").Cookie[]} cookies
 */
export function sessionId(cookies) {
  return cookies.find(isSessionCookie)?.value ?? "";
}

/**
 * Whether a cookie change gave OLAT's session cookie a new value.
 * @param {{ removed: boolean, cookie: { name: string, domain: string } }} change
 */
export function isNewSession(change) {
  return !change.removed && isSessionCookie(change.cookie);
}

/**
 * The pieces ``connect`` needs, taken from the extension APIs.
 * @param {typeof chrome} api
 * @returns {import("./connect.js").Deps}
 */
function depsFrom(api) {
  return {
    pairing: async () => /** @type {any} */ (await api.storage.local.get("pairing")).pairing,
    cookies: (/** @type {{ domain: string }} */ filter) => api.cookies.getAll(filter),
    fetch: globalThis.fetch.bind(globalThis),
  };
}

/**
 * ``run`` sends the session and shows the outcome on the toolbar button; ``runIfNew`` does
 * so only when the session cookie changed since the last session the Worker took.
 * @param {typeof chrome} api
 */
export function syncer(api) {
  const deps = depsFrom(api);
  const current = async () => sessionId(await deps.cookies({ domain: OLAT_HOST }));

  /** @returns {Promise<import("./connect.js").Result>} */
  async function run() {
    const id = await current();
    const result = await connect(deps);
    // Kept in storage: the browser stops and restarts the service worker often.
    await api.storage.local.set({ sent: result.state === "connected" ? id : "" });
    // Firefox for Android has no toolbar badge.
    await api.action.setBadgeText?.({ text: BADGES[result.state] });
    await api.action.setTitle?.({ title: `olat-mcp: ${result.message}` });
    return result;
  }

  async function runIfNew() {
    const id = await current();
    const { sent } = /** @type {any} */ (await api.storage.local.get("sent"));
    return id !== "" && id !== sent ? run() : undefined;
  }

  return { run, runIfNew };
}
