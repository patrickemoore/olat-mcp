import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError, Google, wait } from "../../setup/js/google/api.js";
import { FakeWeb, failure } from "./fake_google.js";

test("call sends the token and JSON, and returns the body", async () => {
  const web = new FakeWeb({ "POST https://x.test/a": (body) => ({ body: { echo: body } }) });
  const answer = await web.google().call("POST", "https://x.test/a", { n: 1 });
  assert.deepEqual(answer, { echo: { n: 1 } });
  assert.equal(web.calls[0]?.headers.Authorization, "Bearer token-1");
  assert.equal(web.calls[0]?.headers["Content-Type"], "application/json");
});

test("call returns {} for an empty body and omits Content-Type without a body", async () => {
  const web = new FakeWeb({ "GET https://x.test/": { status: 204 } });
  assert.deepEqual(await web.google().call("GET", "https://x.test/"), {});
  assert.equal(web.calls[0]?.headers["Content-Type"], undefined);
});

test("call raises ApiError with Google's message or the status", async () => {
  const web = new FakeWeb({
    "GET https://x.test/a": failure(403, "denied"),
    "GET https://x.test/b": { status: 500, body: {} },
  });
  await assert.rejects(
    web.google().call("GET", "https://x.test/a"),
    (e) => e instanceof ApiError && e.status === 403 && e.message === "denied",
  );
  await assert.rejects(web.google().call("GET", "https://x.test/b"), /HTTP 500/);
});

test("finish polls until done and returns the response", async () => {
  let polls = 0;
  const web = new FakeWeb({
    "GET https://x.test/operations/1": () => ({
      body: { name: "operations/1", done: ++polls > 1, response: { ok: true } },
    }),
  });
  const result = await web.google().finish("https://x.test", { name: "operations/1" });
  assert.deepEqual(result, { ok: true });
  assert.equal(polls, 2);
});

test("finish raises the operation's error, or gives up after a while", async () => {
  const google = new FakeWeb({}).google();
  await assert.rejects(
    google.finish("https://x.test", { name: "o", done: true, error: { message: "quota" } }),
    /quota/,
  );
  const stuck = new FakeWeb({ "GET https://x.test/o": { body: { name: "o" } } }).google();
  await assert.rejects(stuck.finish("https://x.test", { name: "o" }), /taking too long/);
});

test("wait resolves after the delay", async () => {
  await wait(1);
});
