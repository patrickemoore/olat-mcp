import { expect, test } from "vitest";
import { createApp, route } from "../../src/hosts/routes.ts";
import { MemoryStore } from "../../src/storage/memory.ts";

const BASE = "https://olat-mcp-abc.a.run.app";
const OWNER = "owner-code-that-is-long-enough";

test("a pushed session is checked with OLAT through the client", async () => {
  const signedIn = { fetch: async () => new Response('<body class="o_body">'), minIntervalMs: 0 };
  const app = await createApp({
    baseUrl: BASE,
    store: new MemoryStore(),
    ownerCode: OWNER,
    olat: signedIn,
  });
  const body = JSON.stringify({ cookies: [{ name: "JSESSIONID", value: "x" }] });
  const headers = { Authorization: `Bearer ${OWNER}` };
  const pushed = await route(
    new Request(`${BASE}/session`, { method: "POST", body, headers }),
    app,
  );
  expect(pushed.status).toBe(204);
  expect((await app.auth.session.load())?.cookies[0]?.value).toBe("x");
  expect(app.deps.now()).toBeInstanceOf(Date);
});
