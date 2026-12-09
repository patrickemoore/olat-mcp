import assert from "node:assert/strict";
import { test } from "node:test";

import { pairExtension, send } from "../../setup/js/extension.js";

test("without chrome.runtime nothing is sent", async () => {
  assert.equal(await send({ type: "hello" }), undefined);
  assert.deepEqual(await pairExtension("https://i", "c", undefined, ["a"]), { installed: false });
});

test("the first id that answers wins; missing ones are skipped", async () => {
  /** @type {string[]} */
  const tried = [];
  const channel = {
    /** @param {string} id @param {any} message */
    async sendMessage(id, message) {
      tried.push(id);
      if (id === "store") {
        throw new Error("Could not establish connection");
      }
      return id === "edge" ? { installed: true, connected: true, got: message } : undefined;
    },
  };
  const answer = await pairExtension("https://i", "c", channel, ["store", "dev", "edge"]);
  assert.deepEqual(answer, {
    installed: true,
    connected: true,
    got: { type: "pair", instance: "https://i", code: "c" },
  });
  assert.deepEqual(tried, ["store", "dev", "edge"]);
  assert.equal(await send({}, channel, ["dev"]), undefined);
});
