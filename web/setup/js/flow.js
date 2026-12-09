/** The steps after the deploy: get the owner code, hand it to the extension. No DOM here. */

import { pairExtension } from "./extension.js";
import { claim, pairLink } from "./worker.js";

/** @typedef {{ origin: string, code: string }} Worker */

export const NOT_INSTALLED =
  "The extension is not installed yet. Add it (step 1) and reload this page; it then connects.";

/**
 * The owner code of the Worker at ``origin``: the one this tab already has for it, or a
 * freshly claimed one. Undefined if the Worker was claimed before and this tab lacks the code.
 * @param {string} origin
 * @param {Worker | undefined} saved
 * @param {typeof fetch} [fetcher]
 * @returns {Promise<string | undefined>}
 */
export async function ownerCodeFor(origin, saved, fetcher) {
  if (saved?.origin === origin) {
    return saved.code;
  }
  return claim(origin, fetcher);
}

/**
 * ``code`` without stray spaces, once the Worker accepted it; throws if it did not.
 * @param {string} origin
 * @param {string} code
 * @param {typeof fetch} [fetcher]
 */
export async function checkCode(origin, code, fetcher) {
  const trimmed = code.trim();
  await pairLink(origin, trimmed, fetcher);
  return trimmed;
}

/**
 * Hand the Worker to the extension, which then pushes the OLAT session; say how it went.
 * @param {Worker} worker
 * @param {import("./extension.js").Runtime | undefined} [channel]
 * @param {readonly string[]} [ids]
 * @returns {Promise<string>}
 */
export async function connectExtension(worker, channel, ids) {
  // Undefined arguments fall back to the browser's runtime and the configured ids.
  const answer = await pairExtension(worker.origin, worker.code, channel, ids);
  if (!answer.installed) {
    return NOT_INSTALLED;
  }
  return answer.message ?? "The extension is connected to your Worker.";
}
