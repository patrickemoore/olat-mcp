import assert from "node:assert/strict";
import { test } from "node:test";

import { MESSAGES } from "../../extension/lib/connect.js";
import { pairWith } from "../../extension/lib/pair.js";
import { fakeChrome } from "./fake_chrome.js";

/** @param {"connected" | "signed-out" | "error"} state */
function setup(state) {
  const fake = fakeChrome();
  const message = state === "signed-out" ? MESSAGES["signed-out"] : state;
  const run = async () => ({ state, message });
  const pair = pairWith(/** @type {any} */ (fake), /** @type {any} */ (run));
  return { fake, pair };
}

test("a pairing is stored as the Worker's origin", async () => {
  const { fake, pair } = setup("connected");
  const reply = await pair({ type: "pair", instance: "https://i.test/", code: "c" });
  assert.deepEqual(reply, { installed: true, connected: true, message: "connected" });
  assert.deepEqual(fake.stored.pairing, { instance: "https://i.test", code: "c" });
});

test("a signed-out pairing says to sign in to OLAT", async () => {
  const { pair } = setup("signed-out");
  const reply = await pair({ type: "pair", instance: "https://i.test", code: "c" });
  assert.equal(reply.connected, false);
  assert.equal(reply.message, MESSAGES["signed-out"]);
});

test("a failed pairing also says to sign in to OLAT", async () => {
  const { pair } = setup("error");
  const reply = await pair({ type: "pair", instance: "https://i.test", code: "c" });
  assert.equal(reply.message, `error ${MESSAGES["signed-out"]}`);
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
