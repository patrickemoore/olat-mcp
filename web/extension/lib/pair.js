/** Pairing: the setup page hands the extension its Worker's address and owner code. */

import { instanceOrigin, MESSAGES } from "./connect.js";

/**
 * Handles a message from the setup page: ``hello`` or ``pair``.
 * @param {typeof chrome} api
 * @param {() => Promise<import("./connect.js").Result>} run
 */
export function pairWith(api, run) {
  /** @param {any} message */
  return async (message) => {
    if (message?.type === "hello") {
      return { installed: true };
    }
    const instance = instanceOrigin(message?.instance);
    if (message?.type !== "pair" || !instance || typeof message.code !== "string") {
      return { installed: true, message: "The setup page sent something unexpected." };
    }
    await api.storage.local.set({ pairing: { instance, code: message.code } });
    const result = await run();
    const plain = result.state === "connected" || result.state === "signed-out";
    const hint = plain ? "" : ` ${MESSAGES["signed-out"]}`;
    return {
      installed: true,
      connected: result.state === "connected",
      message: result.message + hint,
    };
  };
}
