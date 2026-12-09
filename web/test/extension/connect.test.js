import assert from "node:assert/strict";
import { test } from "node:test";

import { connect, instanceOrigin, MESSAGES } from "../../extension/lib/connect.js";

const PAIRING = { instance: "https://i.test", code: "owner" };
const COOKIE = { name: "JSESSIONID", value: "s", domain: "lms.uzh.ch", path: "/" };

/** @param {number | Error} answer @param {object} [overrides] */
function deps(answer, overrides = {}) {
  /** @type {{ url: string, init: any }[]} */
  const sent = [];
  /** @type {any} */
  const fetch = async (/** @type {string} */ url, /** @type {any} */ init) => {
    sent.push({ url, init });
    if (answer instanceof Error) {
      throw answer;
    }
    return new Response(null, { status: answer });
  };
  return { sent, pairing: async () => PAIRING, cookies: async () => [COOKIE], fetch, ...overrides };
}

test("a working session is pushed with the owner code", async () => {
  const d = deps(204);
  assert.deepEqual(await connect(d), { state: "connected", message: MESSAGES.connected });
  assert.equal(d.sent[0]?.url, "https://i.test/session");
  assert.equal(d.sent[0]?.init.headers.Authorization, "Bearer owner");
  assert.deepEqual(JSON.parse(d.sent[0]?.init.body).cookies, [COOKIE]);
});

test("each failure has its own state", async () => {
  assert.equal((await connect(deps(422))).state, "signed-out");
  assert.equal((await connect(deps(204, { cookies: async () => [] }))).state, "signed-out");
  assert.equal((await connect(deps(204, { pairing: async () => undefined }))).state, "unpaired");
  assert.deepEqual(await connect(deps(401)), { state: "error", message: MESSAGES.wrongCode });
  assert.match((await connect(deps(500))).message, /HTTP 500/);
  assert.deepEqual(await connect(deps(new TypeError("offline"))), {
    state: "error",
    message: MESSAGES.unreachable,
  });
});

test("any plain https origin is accepted as the Worker", () => {
  assert.equal(
    instanceOrigin("https://olat-mcp.student.workers.dev"),
    "https://olat-mcp.student.workers.dev",
  );
  assert.equal(instanceOrigin("https://olat.example.ch/"), "https://olat.example.ch");
  assert.equal(instanceOrigin("https://i.test/"), "https://i.test");
  for (const bad of [
    "http://i.test",
    "https://i.test/x",
    "https://i.test/?a",
    "https://u:p@i.test",
    "nonsense",
    7,
  ]) {
    assert.equal(instanceOrigin(bad), undefined, String(bad));
  }
});
