/** Just enough of a page's window for the setup page's and the content script's tests. */

/** @param {string} [mark] the extension's mark on the page, if it is installed */
export function fakeWindow(mark) {
  /** @type {((event: any) => void)[]} */
  const listeners = [];
  /** @type {any[]} */
  const posted = [];
  const window = /** @type {any} */ ({
    document: { documentElement: { dataset: mark ? { olatMcp: mark } : {} } },
    location: { origin: "https://setup.test" },
    addEventListener: (/** @type {string} */ _type, /** @type {any} */ listener) =>
      listeners.push(listener),
    removeEventListener: (/** @type {string} */ _type, /** @type {any} */ listener) =>
      listeners.splice(listeners.indexOf(listener), 1),
    postMessage: (/** @type {any} */ data) => posted.push(data),
  });
  /** Deliver ``data`` as a window message from ``source`` (the page itself by default). */
  const receive = (/** @type {any} */ data, /** @type {any} */ source = window) => {
    for (const listener of [...listeners]) {
      listener({ data, source });
    }
  };
  return { window, listeners, posted, receive };
}
