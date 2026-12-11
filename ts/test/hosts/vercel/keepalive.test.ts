import { afterEach, expect, test, vi } from "vitest";
import { cookie, newSession } from "../../../src/client/index.ts";
import { appFor, keepAliveHandler } from "../../../src/hosts/vercel/app.ts";
import { MemoryStore } from "../../../src/storage/memory.ts";
import { serve } from "./serve.ts";

afterEach(() => {
  vi.unstubAllGlobals();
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
