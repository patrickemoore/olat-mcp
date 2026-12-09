import assert from "node:assert/strict";
import { test } from "node:test";

import { checkCode, connectExtension, NOT_INSTALLED, ownerCodeFor } from "../../setup/js/flow.js";
import { WRONG_CODE } from "../../setup/js/worker.js";
import { FakeWorker } from "./fake_worker.js";

const ORIGIN = "https://olat-mcp.student.workers.dev";
const CODE = "a-generated-owner-code-1234";
const WORKER = { origin: ORIGIN, code: CODE };

test("this tab's code for the same Worker is reused without a claim", async () => {
  const worker = new FakeWorker({});
  assert.equal(await ownerCodeFor(ORIGIN, WORKER, worker.fetch), CODE);
  assert.deepEqual(worker.calls, []);
});

test("another Worker is claimed", async () => {
  const worker = new FakeWorker({
    [`POST ${ORIGIN}/claim`]: { status: 201, body: { owner_code: CODE } },
  });
  const other = { origin: "https://old.example.ch", code: "old" };
  assert.equal(await ownerCodeFor(ORIGIN, other, worker.fetch), CODE);
  assert.equal(await ownerCodeFor(ORIGIN, undefined, worker.fetch), CODE);
});

test("a pasted code is trimmed and checked with the Worker", async () => {
  const good = new FakeWorker({ [`POST ${ORIGIN}/pair`]: { body: { url: "u" } } });
  assert.equal(await checkCode(ORIGIN, ` ${CODE}\n`, good.fetch), CODE);
  assert.equal(good.calls[0]?.headers.Authorization, `Bearer ${CODE}`);
  const bad = new FakeWorker({ [`POST ${ORIGIN}/pair`]: { status: 401 } });
  await assert.rejects(checkCode(ORIGIN, "guess", bad.fetch), { message: WRONG_CODE });
});

test("the extension's answer is shown, or how to install it", async () => {
  /** @type {any[]} */
  const sent = [];
  const channel = {
    /** @param {string} _id @param {any} message */
    async sendMessage(_id, message) {
      sent.push(message);
      return { installed: true, connected: true, message: "Connected." };
    },
  };
  assert.equal(await connectExtension(WORKER, channel, ["dev"]), "Connected.");
  assert.deepEqual(sent, [{ type: "pair", instance: ORIGIN, code: CODE }]);
  const silent = { sendMessage: async () => ({ installed: true }) };
  assert.match(await connectExtension(WORKER, silent, ["dev"]), /connected to your Worker/);
  assert.equal(await connectExtension(WORKER, undefined, ["dev"]), NOT_INSTALLED);
  assert.equal(await connectExtension(WORKER), NOT_INSTALLED);
});
