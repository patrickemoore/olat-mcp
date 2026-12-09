/** Sends the OLAT session to the student's instance and says how it went. */

import { OLAT_HOST, sessionFrom } from "./session.js";

/** @typedef {{ instance: string, code: string }} Pairing */
/** @typedef {"connected" | "signed-out" | "unpaired" | "error"} State */
/** @typedef {{ state: State, message: string }} Result */
/**
 * @typedef {object} Deps
 * @property {() => Promise<Pairing | undefined>} pairing
 * @property {(filter: { domain: string }) => Promise<import("./session.js").Cookie[]>} cookies
 * @property {typeof fetch} fetch
 */

export const MESSAGES = {
  connected: "Connected: your instance can read OLAT.",
  "signed-out": "Sign in to lms.uzh.ch; the extension then connects by itself.",
  unpaired: "Not set up yet. Open the setup page to connect your instance.",
  wrongCode: "Your instance did not accept the owner code. Open the setup page again.",
  unreachable: "Could not reach your instance. Try again in a minute.",
};

/**
 * The origin of ``raw`` if it is an instance address the extension may send cookies to.
 * @param {unknown} raw
 * @returns {string | undefined}
 */
export function instanceOrigin(raw) {
  if (typeof raw !== "string" || !URL.canParse(raw)) {
    return undefined;
  }
  const url = new URL(raw);
  const plain = url.protocol === "https:" && url.pathname === "/" && !url.search && !url.hash;
  return plain && !url.username && !url.password ? url.origin : undefined;
}

/**
 * Push the current OLAT session to the paired instance.
 * @param {Deps} deps
 * @returns {Promise<Result>}
 */
export async function connect(deps) {
  const pairing = await deps.pairing();
  if (!pairing) {
    return { state: "unpaired", message: MESSAGES.unpaired };
  }
  const session = sessionFrom(await deps.cookies({ domain: OLAT_HOST }));
  if (session.cookies.length === 0) {
    return { state: "signed-out", message: MESSAGES["signed-out"] };
  }
  return push(deps.fetch, pairing, JSON.stringify(session));
}

/**
 * @param {typeof fetch} fetcher
 * @param {Pairing} pairing
 * @param {string} body
 * @returns {Promise<Result>}
 */
async function push(fetcher, pairing, body) {
  const headers = { Authorization: `Bearer ${pairing.code}`, "Content-Type": "application/json" };
  let status;
  try {
    status = (await fetcher(`${pairing.instance}/session`, { method: "POST", headers, body }))
      .status;
  } catch {
    return { state: "error", message: MESSAGES.unreachable };
  }
  if (status === 204) {
    return { state: "connected", message: MESSAGES.connected };
  }
  if (status === 422) {
    return { state: "signed-out", message: MESSAGES["signed-out"] };
  }
  const message = status === 401 ? MESSAGES.wrongCode : `Your instance answered HTTP ${status}.`;
  return { state: "error", message };
}
