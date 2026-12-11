import assert from "node:assert/strict";
import { test } from "node:test";

import { pairExtension, send } from "../../setup/js/extension.js";
import { fakeWindow } from "../extension/fake_window.js";

test("without the extension's mark on the page nothing is sent", async () => {
  const win = fakeWindow();
  assert.equal(await send({ type: "hello" }, win.window), undefined);
  assert.deepEqual(await pairExtension("https://i", "c", win.window), { installed: false });
  assert.deepEqual(win.posted, []);
});

test("the extension's reply to this request is the answer; other messages are ignored", async () => {
  const win = fakeWindow("installed");
  const answer = pairExtension("https://i", "c", win.window);
  const request = win.posted[0];
  assert.deepEqual(request.message, { type: "pair", instance: "https://i", code: "c" });
  win.receive({ olatMcp: "reply", id: "other", answer: "no" });
  win.receive({ olatMcp: "reply", id: request.id, answer: "no" }, {});
  win.receive({ olatMcp: "reply", id: request.id, answer: { installed: true } });
  assert.deepEqual(await answer, { installed: true });
  assert.equal(win.listeners.length, 0);
});
