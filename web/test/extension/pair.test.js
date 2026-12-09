import assert from "node:assert/strict";
import { test } from "node:test";

import { pairWith } from "../../extension/lib/pair.js";
import { fakeChrome } from "./fake_chrome.js";

/** @param {"connected" | "signed-out"} state */
function setup(state) {
  const fake = fakeChrome();
  const run = async () => ({ state, message: state });
  const pair = pairWith(/** @type {any} */ (fake), /** @type {any} */ (run));
  return { fake, pair };
}

test("a pairing is stored as the instance's origin", async () => {
  const { fake, pair } = setup("connected");
  const reply = await pair({ type: "pair", instance: "https://i.test/", code: "c" });
  assert.deepEqual(reply, { installed: true, connected: true, message: "connected" });
  assert.deepEqual(fake.stored.pairing, { instance: "https://i.test", code: "c" });
});

test("a signed-out pairing says to sign in to OLAT", async () => {
  const { pair } = setup("signed-out");
  const reply = await pair({ type: "pair", instance: "https://i.test", code: "c" });
  assert.equal(reply.connected, false);
  assert.match(String(reply.message), /Sign in to lms.uzh.ch/);
});

test("anything else is refused and stores nothing", async () => {
  const { fake, pair } = setup("connected");
  for (const bad of [
    null,
    { type: "pair", instance: "http://i.test", code: "c" },
    { type: "pair", instance: "https://i.test" },
    { type: "other" },
  ]) {
    assert.match(String((await pair(bad)).message), /unexpected/);
  }
  assert.equal(fake.stored.pairing, undefined);
});
