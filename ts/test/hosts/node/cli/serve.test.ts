import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, expect, test } from "vitest";
import { localStores } from "../../../../src/hosts/node/cli/local.ts";
import { serveHttp, serveStdio } from "../../../../src/hosts/node/cli/serve.ts";
import { StubOlat } from "../../../support/stub-olat.ts";
import { fakeDeps } from "./fake-deps.ts";

const ENV = {
  OLAT_MCP_BASE_URL: "http://127.0.0.1",
  OLAT_MCP_OWNER_CODE: "owner-code-that-is-long-enough",
  OLAT_MCP_SESSION_KEY: "a-session-key-that-is-long-enough-0123456789",
  PORT: "0",
};

let server: Server | undefined;
afterEach(() => server?.close());

test("serve --http listens on $PORT and guards /mcp; SIGTERM closes it", async () => {
  server = await serveHttp(ENV);
  const { port } = server.address() as AddressInfo;
  const response = await fetch(`http://127.0.0.1:${port}/mcp`, { method: "POST", body: "{}" });
  expect(response.status).toBe(401);
  const closed = new Promise((resolve) => server?.on("close", resolve));
  process.emit("SIGTERM");
  await closed;
  expect(server.listening).toBe(false);
});

test("serve --http fails in one error when the port is taken", async () => {
  server = await serveHttp(ENV);
  const { port } = server.address() as AddressInfo;
  await expect(serveHttp({ ...ENV, PORT: String(port) })).rejects.toThrow(/EADDRINUSE/);
});

test("serve over stdio answers with this computer's session", async () => {
  new StubOlat().install();
  const deps = await fakeDeps();
  const { session } = await localStores(deps);
  await session.save({ cookies: [], windowId: "1", signedInAt: "2026-12-09T10:00:00+00:00" });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await serveStdio(deps, serverSide);
  const client = new Client({ name: "test", version: "1" });
  await client.connect(clientSide);
  const result = await client.callTool({ name: "session_status", arguments: {} });
  const [content] = result.content as { text: string }[];
  expect(JSON.parse(content?.text ?? "{}")).toMatchObject({
    signed_in: true,
    signed_in_at: "2026-12-09T10:00:00+00:00",
  });
  await client.close();
});
