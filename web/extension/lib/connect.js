/**
 * Sends the OLAT session to the student's own Worker and says how it went.
 *
 * The Worker can live at any https origin the student chooses, so the manifest cannot list
 * it. No host permission is needed for it: /session answers CORS for every origin and
 * authenticates with the owner code in a header, never with cookies, so a plain cross-origin
 * fetch from the service worker is allowed. Optional host permissions would add a browser
 * prompt for every student and buy nothing. The only host permission is lms.uzh.ch, to read
 * its cookies.
 */

import { OLAT_HOST, sessionFrom } from "./session.js";

/** @typedef {{ instance: string, code: string }} Pairing The Worker's origin and owner code. */
/** @typedef {"connected" | "signed-out" | "unpaired" | "error"} State */
/** @typedef {{ state: State, message: string }} Result */
/**
 * @typedef {object} Deps
 * @property {() => Promise<Pairing | undefined>} pairing
 * @property {(filter: { domain: string }) => Promise<import("./session.js").Cookie[]>} cookies
 * @property {typeof fetch} fetch
 */

export const MESSAGES = {
  connected: "Connected: your Worker can read OLAT.",
  "signed-out": "Sign in to lms.uzh.ch; the extension then connects by itself.",
  unpaired: "Not set up yet. Open the setup page to connect your Worker.",
  wrongCode: "Your Worker did not accept the owner code. Open the setup page again.",
  unreachable: "Could not reach your Worker. Try again in a minute.",
};

/**
 * The origin of ``raw`` if it is a Worker address the extension may send cookies to.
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
 * Push the current OLAT session to the paired Worker.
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
  const message = status === 401 ? MESSAGES.wrongCode : `Your Worker answered HTTP ${status}.`;
  return { state: "error", message };
}
