/** Talks to the olat-mcp browser extension, which accepts messages from this page only. */

import { EXTENSION_IDS } from "./config.js";

/** @typedef {{ sendMessage: (id: string, message: unknown) => Promise<any> }} Runtime */

/**
 * The extension's runtime messaging, when this browser can reach any extension.
 * @returns {Runtime | undefined}
 */
function runtime() {
  // Pages only see chrome.runtime when an installed extension lets them talk to it.
  return /** @type {any} */ (globalThis).chrome?.runtime;
}

/**
 * Send ``message`` to the first installed copy of the extension; return its answer.
 * @param {unknown} message
 * @param {Runtime | undefined} [channel]
 * @param {readonly string[]} [ids]
 * @returns {Promise<any>}
 */
export async function send(message, channel = runtime(), ids = EXTENSION_IDS) {
  if (!channel) {
    return undefined;
  }
  for (const id of ids) {
    try {
      const answer = await channel.sendMessage(id, message);
      if (answer) {
        return answer;
      }
    } catch {
      // Not installed under this id; try the next one.
    }
  }
  return undefined;
}

/**
 * Hand the instance to the extension; it then connects OLAT by itself.
 * @param {string} instance
 * @param {string} code
 * @param {Runtime | undefined} [channel]
 * @param {readonly string[]} [ids]
 * @returns {Promise<{ installed: boolean, connected?: boolean, message?: string }>}
 */
export async function pairExtension(instance, code, channel = runtime(), ids = EXTENSION_IDS) {
  const answer = await send({ type: "pair", instance, code }, channel, ids);
  return answer ?? { installed: false };
}
