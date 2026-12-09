import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { expect, test } from "vitest";
import { utf8 } from "../../src/crypto/base64.ts";
import { deriveKeys } from "../../src/crypto/keys.ts";
import { createMcpServer, NO_SESSION, SIGNED_IN } from "../../src/server/app.ts";
import { MemoryStore } from "../../src/storage/memory.ts";
import { SeenStore } from "../../src/storage/seen.ts";
import { SessionStore } from "../../src/storage/session.ts";

async function status(session: SessionStore): Promise<Record<string, unknown>> {
  const store = new MemoryStore();
  const server = createMcpServer({
    session,
    seen: new SeenStore(store),
    baseUrl: "https://x.example",
    now: () => new Date(),
  });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1" });
  await Promise.all([server.connect(a), client.connect(b)]);
  const result = (await client.callTool({ name: "session_status" })) as {
    content: { text: string }[];
  };
  await client.close();
  return JSON.parse(result.content[0]?.text ?? "{}");
}

test("session_status tells whether a session is stored", async () => {
  const session = new SessionStore(
    new MemoryStore(),
    (await deriveKeys(utf8("k".repeat(32)))).session,
  );
  expect(await status(session)).toEqual({
    signed_in: false,
    signed_in_at: null,
    message: NO_SESSION,
  });
  await session.save({ cookies: [], window_id: "1", signed_in_at: "2026-12-01T10:00:00+00:00" });
  expect(await status(session)).toEqual({
    signed_in: true,
    signed_in_at: "2026-12-01T10:00:00+00:00",
    message: SIGNED_IN,
  });
});
