import assert from "node:assert/strict";
import { test } from "node:test";

import { settle } from "./fake_chrome.js";
import { fakeWindow } from "./fake_window.js";

/** Install a fake page and extension API as globals; return the page and what was sent. */
function install() {
  const win = fakeWindow();
  /** @type {any[]} */
  const sent = [];
  const g = /** @type {any} */ (globalThis);
  Object.assign(g, { window: win.window, document: win.window.document });
  g.location = win.window.location;
  g.chrome = {
    runtime: {
      sendMessage: async (/** @type {any} */ message) => {
        sent.push(message);
        if (message.fail) {
          throw new Error("no listener");
        }
        return { installed: true };
      },
    },
  };
  return { win, sent };
}

test("the content script marks the page and relays only the page's own requests", async () => {
  const { win, sent } = install();
  await import("../../extension/bridge.js");
  assert.equal(win.window.document.documentElement.dataset.olatMcp, "installed");
  win.receive({ olatMcp: "request", id: 1, message: { type: "hello" } }, {});
  win.receive({ olatMcp: "other" });
  win.receive({ olatMcp: "request", id: 2, message: { type: "hello" } });
  win.receive({ olatMcp: "request", id: 3, message: { fail: true } });
  await settle();
  assert.deepEqual(sent, [{ type: "hello" }, { fail: true }]);
  assert.deepEqual(win.posted, [
    { olatMcp: "reply", id: 2, answer: { installed: true } },
    { olatMcp: "reply", id: 3, answer: undefined },
  ]);
});
