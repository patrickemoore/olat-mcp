/** Just enough of the extension APIs for the service worker's tests. */

/** @typedef {(...args: any[]) => any} Listener */

function event() {
  /** @type {Listener[]} */
  const listeners = [];
  return {
    listeners,
    addListener: (/** @type {Listener} */ listener) => listeners.push(listener),
    fire: (/** @type {any[]} */ ...args) => listeners.map((listener) => listener(...args)),
  };
}

/** @param {{ badge: string, title: string }} shown */
function action(shown) {
  return {
    onClicked: event(),
    setBadgeText: async (/** @type {{ text: string }} */ b) => {
      shown.badge = b.text;
    },
    setTitle: async (/** @type {{ title: string }} */ t) => {
      shown.title = t.title;
    },
  };
}

/** @param {{ pairing?: object, cookies?: object[] }} [state] */
export function fakeChrome(state = {}) {
  /** @type {Record<string, any>} */
  const stored = state.pairing ? { pairing: state.pairing } : {};
  const shown = { badge: "", title: "" };
  /** @type {string[]} */
  const opened = [];
  const fake = {
    stored,
    shown,
    opened,
    storage: {
      local: {
        get: async (/** @type {string} */ key) => ({ [key]: stored[key] }),
        set: async (/** @type {object} */ items) => Object.assign(stored, items),
      },
    },
    cookies: { getAll: async () => state.cookies ?? [], onChanged: event() },
    action: action(shown),
    tabs: {
      onUpdated: event(),
      create: async (/** @type {{ url: string }} */ tab) => opened.push(tab.url),
    },
    runtime: { onMessageExternal: event() },
  };
  return fake;
}

/** Wait until queued promise callbacks have run. */
export function settle() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
