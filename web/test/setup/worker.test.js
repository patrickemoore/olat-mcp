import assert from "node:assert/strict";
import { test } from "node:test";

import {
  claim,
  LOCKED,
  mcpUrl,
  pairLink,
  UNREACHABLE,
  WRONG_CODE,
  workerOrigin,
} from "../../setup/js/worker.js";
import { FakeWorker } from "./fake_worker.js";

const ORIGIN = "https://olat-mcp.student.workers.dev";
const CODE = "a-generated-owner-code-1234";

test("a Worker address is reduced to its origin", () => {
  for (const raw of [
    ORIGIN,
    `${ORIGIN}/`,
    `  ${ORIGIN}/mcp `,
    `${ORIGIN}/mcp/`,
    "olat-mcp.student.workers.dev",
  ]) {
    assert.equal(workerOrigin(raw), ORIGIN, raw);
  }
  assert.equal(workerOrigin("https://olat.example.ch"), "https://olat.example.ch");
});

test("anything that is not a plain https origin is refused", () => {
  for (const bad of [
    "",
    "http://olat-mcp.student.workers.dev",
    "javascript:alert(1)",
    "https://localhost",
    `${ORIGIN}/other`,
    `${ORIGIN}/?a=1`,
    `${ORIGIN}/#x`,
    "https://u:p@olat-mcp.student.workers.dev",
    "https://exa mple.com",
  ]) {
    assert.equal(workerOrigin(bad), undefined, bad);
  }
});

test("a fresh Worker hands out its owner code once", async () => {
  const fresh = new FakeWorker({
    [`POST ${ORIGIN}/claim`]: { status: 201, body: { owner_code: CODE, mcp_url: mcpUrl(ORIGIN) } },
  });
  assert.equal(await claim(ORIGIN, fresh.fetch), CODE);
  const taken = new FakeWorker({ [`POST ${ORIGIN}/claim`]: { status: 409, body: {} } });
  assert.equal(await claim(ORIGIN, taken.fetch), undefined);
  // A Google Cloud instance has no /claim: its setup chose the owner code.
  assert.equal(await claim(ORIGIN, new FakeWorker({}).fetch), undefined);
});

test("a claim from something that is not a Worker fails clearly", async () => {
  const broken = new FakeWorker({ [`POST ${ORIGIN}/claim`]: { status: 500, body: {} } });
  await assert.rejects(claim(ORIGIN, broken.fetch), /HTTP 500. Is this its address/);
  const short = new FakeWorker({
    [`POST ${ORIGIN}/claim`]: { status: 201, body: { owner_code: "x" } },
  });
  await assert.rejects(claim(ORIGIN, short.fetch), /HTTP 201/);
  const html = new FakeWorker({ [`POST ${ORIGIN}/claim`]: { status: 201 } });
  await assert.rejects(claim(ORIGIN, html.fetch), /HTTP 201/);
  const down = new FakeWorker({ [`POST ${ORIGIN}/claim`]: new TypeError("Failed to fetch") });
  await assert.rejects(claim(ORIGIN, down.fetch), { message: UNREACHABLE });
});

test("pairLink asks for a ticket with the owner code", async () => {
  const worker = new FakeWorker({
    [`POST ${ORIGIN}/pair`]: { body: { url: `${ORIGIN}/remember?ticket=t` } },
  });
  assert.equal(await pairLink(ORIGIN, CODE, worker.fetch), `${ORIGIN}/remember?ticket=t`);
  assert.equal(worker.calls[0]?.headers.Authorization, `Bearer ${CODE}`);
});

test("pairLink explains a refused code, a lockout and other failures", async () => {
  for (const [status, message] of /** @type {const} */ ([
    [401, WRONG_CODE],
    [429, LOCKED],
    [503, "Your Worker answered HTTP 503. Try again in a minute."],
  ])) {
    const worker = new FakeWorker({ [`POST ${ORIGIN}/pair`]: { status } });
    await assert.rejects(pairLink(ORIGIN, CODE, worker.fetch), { message });
  }
});

test("the default fetch is the browser's", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = new FakeWorker({ [`POST ${ORIGIN}/claim`]: { status: 409 } }).fetch;
  try {
    assert.equal(await claim(ORIGIN), undefined);
    await assert.rejects(pairLink(ORIGIN, CODE), /HTTP 404/);
  } finally {
    globalThis.fetch = original;
  }
});
