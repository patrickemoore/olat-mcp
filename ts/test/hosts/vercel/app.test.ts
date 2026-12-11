import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, expect, test, vi } from "vitest";
import { cookie, newSession } from "../../../src/client/index.ts";
import {
  appFor,
  baseUrlFrom,
  keepAliveHandler,
  NO_DATABASE,
  storeFrom,
  vercelHandler,
} from "../../../src/hosts/vercel/app.ts";
import { MemoryStore } from "../../../src/storage/memory.ts";
import { RedisStore } from "../../../src/storage/redis.ts";

type Handler = (req: IncomingMessage, res: ServerResponse) => Promise<void>;
const DOMAIN = "olat-mcp-student.vercel.app";

async function serve(handler: Handler, path: string, init?: RequestInit) {
  const server = createServer((req, res) => void handler(req, res));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  try {
    return await fetch(`http://127.0.0.1:${port}${path}`, init);
  } finally {
    server.close();
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

test("the database comes from either name the Upstash integration uses", () => {
  expect(storeFrom({})).toBeNull();
  expect(storeFrom({ KV_REST_API_URL: "https://r", KV_REST_API_TOKEN: "t" })).toBeInstanceOf(
    RedisStore,
  );
  const upstash = { UPSTASH_REDIS_REST_URL: "https://r", UPSTASH_REDIS_REST_TOKEN: "t" };
  expect(storeFrom(upstash)).toBeInstanceOf(RedisStore);
});

test("the base URL is pinned, else the production domain, else the host", () => {
  expect(baseUrlFrom({ OLAT_MCP_BASE_URL: "https://o.example/" }, "h")).toBe("https://o.example");
  expect(baseUrlFrom({ VERCEL_PROJECT_PRODUCTION_URL: DOMAIN }, "h")).toBe(`https://${DOMAIN}`);
  expect(baseUrlFrom({}, "h.example")).toBe("https://h.example");
  expect(baseUrlFrom({}, undefined)).toBe("https://localhost");
});

test("a fresh project is claimed once and serves its production domain", async () => {
  const handler = vercelHandler({ VERCEL_PROJECT_PRODUCTION_URL: DOMAIN }, new MemoryStore());
  const claimed = await serve(handler, "/claim", { method: "POST" });
  expect(claimed.status).toBe(201);
  expect(((await claimed.json()) as { mcp_url: string }).mcp_url).toBe(`https://${DOMAIN}/mcp`);
  expect((await serve(handler, "/claim", { method: "POST" })).status).toBe(409);
});

test("without a database every route says how to add one", async () => {
  const response = await serve(vercelHandler({}), "/mcp");
  expect(response.status).toBe(503);
  expect(await response.text()).toBe(NO_DATABASE);
});

test("a broken configuration answers 500 and the next request tries again", async () => {
  const env = { OLAT_MCP_SESSION_KEY: "short", OLAT_MCP_BASE_URL: "https://broken.example" };
  const handler = vercelHandler(env, new MemoryStore());
  expect((await serve(handler, "/claim", { method: "POST" })).status).toBe(500);
  expect((await serve(handler, "/claim", { method: "POST" })).status).toBe(500);
});

test("the keep-alive touches OLAT with the stored session", async () => {
  const store = new MemoryStore();
  const env = { OLAT_MCP_BASE_URL: "https://keep.example" };
  const app = await appFor(env, store, "https://keep.example");
  await app.auth.session.save(newSession([cookie("a", "1")], "1"));
  const real = fetch;
  const olat = vi.fn(async () => new Response('<body class="o_body">'));
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
    String(input).startsWith("http://127.0.0.1") ? real(input, init) : olat(),
  );
  expect((await serve(keepAliveHandler(env, store), "/", { method: "POST" })).status).toBe(204);
  expect(olat).toHaveBeenCalledOnce();
});

test("the keep-alive answers 503 without a database or a session", async () => {
  expect((await serve(keepAliveHandler({}), "/")).status).toBe(503);
  const env = { OLAT_MCP_BASE_URL: "https://empty.example" };
  expect((await serve(keepAliveHandler(env, new MemoryStore()), "/")).status).toBe(503);
});

test("the entry points export handlers built from the environment", async () => {
  expect(typeof (await import("../../../src/hosts/vercel/entry.ts")).default).toBe("function");
  const keep = await import("../../../src/hosts/vercel/keepalive-entry.ts");
  expect(typeof keep.default).toBe("function");
});

test("the keep-alive answers 503 when OLAT cannot be reached", async () => {
  const store = new MemoryStore();
  const env = { OLAT_MCP_BASE_URL: "https://down.example" };
  const app = await appFor(env, store, "https://down.example");
  await app.auth.session.save(newSession([cookie("a", "1")], "1"));
  const real = fetch;
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
    String(input).startsWith("http://127.0.0.1")
      ? real(input, init)
      : Promise.reject(new Error("down")),
  );
  expect((await serve(keepAliveHandler(env, store), "/")).status).toBe(503);
});
