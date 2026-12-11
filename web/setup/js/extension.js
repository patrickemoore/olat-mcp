/**
 * Talks to the olat-mcp browser extension through its content script on this page
 * (extension/bridge.js), which marks the page once it is there.
 */

/**
 * Send ``message`` to the extension and return its answer; undefined if it is not installed.
 * @param {unknown} message
 * @param {Window} [win]
 * @returns {Promise<any>}
 */
export function send(message, win = window) {
  if (win.document.documentElement.dataset.olatMcp !== "installed") {
    return Promise.resolve(undefined);
  }
  const id = crypto.randomUUID();
  return new Promise((resolve) => {
    /** @param {MessageEvent} event */
    const onReply = (event) => {
      if (event.source === win && event.data?.olatMcp === "reply" && event.data.id === id) {
        win.removeEventListener("message", onReply);
        resolve(event.data.answer);
      }
    };
    win.addEventListener("message", onReply);
    win.postMessage({ olatMcp: "request", id, message }, win.location.origin);
  });
}

/**
 * Hand the instance to the extension; it then connects OLAT by itself.
 * @param {string} instance
 * @param {string} code
 * @param {Window} [win]
 * @returns {Promise<{ installed: boolean, connected?: boolean, message?: string }>}
 */
export async function pairExtension(instance, code, win) {
  const answer = await send({ type: "pair", instance, code }, win);
  return answer ?? { installed: false };
}
