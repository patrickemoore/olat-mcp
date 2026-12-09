import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, expect, test } from "vitest";
import { createNodeServer, storeFor } from "../../../src/hosts/node/server.ts";
import type { NodeSettings } from "../../../src/hosts/node/settings.ts";
import { FirestoreStore } from "../../../src/storage/firestore.ts";
import { MemoryStore } from "../../../src/storage/memory.ts";
import { KEEPALIVE, oidc, testKeys } from "../../support/google.ts";

const SETTINGS: NodeSettings = {
  baseUrl: "https://olat-mcp-abc.a.run.app",
  ownerCode: "owner-code-that-is-long-enough",
  sessionKey: "a-session-key-that-is-long-enough-0123456789",
  keepaliveServiceAccount: KEEPALIVE,
  googleCloudProject: undefined,
  port: 0,
};
const STATE = JSON.stringify({
  cookies: [{ name: "a", value: "1" }],
  window_id: "1",
  signed_in_at: null,
});

let server: Server | undefined;
afterEach(() => server?.close());

async function start(alive: () => boolean, settings = SETTINGS): Promise<string> {
  const fetch = async () => new Response(`<body class="${alive() ? "o_body" : "o_dmz"}">`);
  server = await createNodeServer(settings, {
    store: new MemoryStore(),
    keys: testKeys,
    olat: { fetch, minIntervalMs: 0 },
    failureDelayMs: 0,
  });
  await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

test("/keepalive touches OLAT for the uptime check only", async () => {
  let alive = true;
  const url = await start(() => alive);
  const owner = { Authorization: `Bearer ${SETTINGS.ownerCode}` };
  expect(
    (await fetch(`${url}/session`, { method: "POST", body: STATE, headers: owner })).status,
  ).toBe(204);
  const auth = { Authorization: `Bearer ${await oidc()}` };
  expect((await fetch(`${url}/keepalive`, { method: "POST" })).status).toBe(401);
  expect((await fetch(`${url}/keepalive`, { method: "POST", headers: auth })).status).toBe(204);
  alive = false;
  expect((await fetch(`${url}/keepalive`, { method: "POST", headers: auth })).status).toBe(503);
  expect((await fetch(`${url}/keepalive`)).status).toBe(404);
});

test("without a keep-alive account there is no /keepalive; MCP still needs a token", async () => {
  const url = await start(() => true, { ...SETTINGS, keepaliveServiceAccount: undefined });
  expect((await fetch(`${url}/keepalive`, { method: "POST" })).status).toBe(404);
  expect((await fetch(`${url}/mcp`, { method: "POST", body: "{}" })).status).toBe(401);
});

test("an error in a route is a 500", async () => {
  let calls = 0;
  const url = await start(() => {
    calls += 1;
    if (calls > 1) {
      throw new Error("boom");
    }
    return true;
  });
  const owner = { Authorization: `Bearer ${SETTINGS.ownerCode}` };
  expect(
    (await fetch(`${url}/session`, { method: "POST", body: STATE, headers: owner })).status,
  ).toBe(204);
  const auth = { Authorization: `Bearer ${await oidc()}` };
  expect((await fetch(`${url}/keepalive`, { method: "POST", headers: auth })).status).toBe(500);
});

test("Firestore on Cloud Run, memory elsewhere", () => {
  expect(storeFor(SETTINGS)).toBeInstanceOf(MemoryStore);
  expect(storeFor({ ...SETTINGS, googleCloudProject: "p" })).toBeInstanceOf(FirestoreStore);
});
