/**
 * The extension's service worker. It connects the instance when the student clicks the
 * toolbar button, when OLAT shows a signed-in page, and right after the setup page pairs it.
 */

import { connect } from "./lib/connect.js";
import { pairWith } from "./lib/pair.js";
import { isOlatPage } from "./lib/session.js";

export const SETUP_PAGE = "https://patrickemoore.github.io/olat-mcp/";
const QUIET = 10 * 60 * 1000; // after a success, OLAT page loads do not reconnect for this long
const BADGES = { connected: "", "signed-out": "!", unpaired: "?", error: "×" };

/**
 * The pieces ``connect`` needs, taken from the extension APIs.
 * @param {typeof chrome} api
 * @returns {import("./lib/connect.js").Deps}
 */
function depsFrom(api) {
  return {
    pairing: async () => /** @type {any} */ (await api.storage.local.get("pairing")).pairing,
    cookies: (/** @type {{ domain: string }} */ filter) => api.cookies.getAll(filter),
    fetch: globalThis.fetch.bind(globalThis),
  };
}

/** @param {typeof chrome} api */
export function extension(api) {
  const deps = depsFrom(api);
  let lastOk = 0;

  /** @returns {Promise<import("./lib/connect.js").Result>} */
  async function run() {
    const result = await connect(deps);
    lastOk = result.state === "connected" ? Date.now() : 0;
    await api.action.setBadgeText({ text: BADGES[result.state] });
    await api.action.setTitle({ title: `olat-mcp: ${result.message}` });
    return result;
  }

  /** @param {chrome.tabs.Tab} tab */
  async function pageLoaded(tab) {
    if (isOlatPage(tab.url) && Date.now() - lastOk > QUIET) {
      await run();
    }
  }

  return { run, pageLoaded, clicked: clickWith(api, run), pair: pairWith(api, run) };
}

/**
 * The toolbar button: connect, or open the page the student needs first.
 * @param {typeof chrome} api
 * @param {() => Promise<import("./lib/connect.js").Result>} run
 */
function clickWith(api, run) {
  return async () => {
    const result = await run();
    if (result.state === "unpaired") {
      await api.tabs.create({ url: SETUP_PAGE });
    } else if (result.state === "signed-out") {
      await api.tabs.create({ url: "https://lms.uzh.ch/" });
    }
  };
}

/** @param {typeof chrome} api */
export function register(api) {
  const handlers = extension(api);
  api.action.onClicked.addListener(() => void handlers.clicked());
  api.tabs.onUpdated.addListener((_id, change, tab) => {
    if (change.status === "complete") {
      void handlers.pageLoaded(tab);
    }
  });
  api.runtime.onMessageExternal.addListener((message, _sender, reply) => {
    handlers.pair(message).then(reply);
    return true; // the reply comes asynchronously
  });
}

if (globalThis.chrome?.runtime?.id) {
  register(chrome);
}
