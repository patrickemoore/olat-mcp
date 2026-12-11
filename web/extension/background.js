/**
 * The extension's service worker. It connects the Worker when the student clicks the
 * toolbar button, right after the setup page pairs it, and whenever OLAT has a session the
 * Worker has not had yet: on a new session cookie or a signed-in OLAT page.
 */

import { pairWith } from "./lib/pair.js";
import { isOlatPage } from "./lib/session.js";
import { isNewSession, syncer } from "./lib/sync.js";

export const SETUP_PAGE = "https://patrickemoore.github.io/olat-mcp/";

/** @param {typeof chrome} api */
export function extension(api) {
  const { run, runIfNew } = syncer(api);
  /**
   * A handler that sends the session when ``wanted`` holds for its event.
   * @template T
   * @param {(event: T) => boolean} wanted
   */
  const on = (wanted) => async (/** @type {T} */ event) => {
    await (wanted(event) ? runIfNew() : undefined);
  };
  return {
    run,
    pageLoaded: on((/** @type {chrome.tabs.Tab} */ tab) => isOlatPage(tab.url)),
    cookieChanged: on(isNewSession),
    clicked: clickWith(api, run),
    pair: pairWith(api, run),
  };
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
  api.cookies.onChanged.addListener((change) => void handlers.cookieChanged(change));
  // Only the setup page has the content script that relays messages (bridge.js).
  api.runtime.onMessage.addListener((message, sender, reply) => {
    if (!sender.url?.startsWith(SETUP_PAGE)) {
      return false;
    }
    handlers.pair(message).then(reply);
    return true; // the reply comes asynchronously
  });
}

if (globalThis.chrome?.runtime?.id) {
  register(chrome);
}
