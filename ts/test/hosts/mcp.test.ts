import { expect, test } from "vitest";
import { utf8 } from "../../src/crypto/base64.ts";
import { deriveKeys } from "../../src/crypto/keys.ts";
import { handleMcp } from "../../src/hosts/mcp.ts";
import { MemoryStore } from "../../src/storage/memory.ts";
import { SeenStore } from "../../src/storage/seen.ts";
import { SessionStore } from "../../src/storage/session.ts";

test("the stateless endpoint has no SSE stream to GET", async () => {
  const store = new MemoryStore();
  const session = new SessionStore(store, (await deriveKeys(utf8("k".repeat(32)))).session);
  const deps = {
    session,
    seen: new SeenStore(store),
    baseUrl: "https://x.example",
    now: () => new Date(),
  };
  const response = await handleMcp(
    new Request("https://x.example/mcp", { headers: { Accept: "text/event-stream" } }),
    deps,
  );
  expect(response.status).toBe(405);
});
