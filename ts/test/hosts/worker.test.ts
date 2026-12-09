import { afterEach, expect, test, vi } from "vitest";
import worker, { appFor, type Env, scheduledKeepAlive } from "../../src/hosts/worker.ts";
import { MemoryStore } from "../../src/storage/memory.ts";

const ORIGIN = "https://olat-mcp.student.workers.dev";

function env(extra: Partial<Env> = {}): Env {
  return { OLAT_MCP_KV: new MemoryStore() as unknown as KVNamespace, ...extra };
}

const call = (e: Env, path: string, init?: RequestInit) =>
  worker.fetch(new Request(`${ORIGIN}${path}`, init) as never, e);

afterEach(() => {
  vi.unstubAllGlobals();
});

test("a fresh Worker is claimed once and serves its own origin", async () => {
  const e = env();
  const claimed = await call(e, "/claim", { method: "POST" });
  expect(claimed.status).toBe(201);
  expect(((await claimed.json()) as { mcp_url: string }).mcp_url).toBe(`${ORIGIN}/mcp`);
  expect((await call(e, "/claim", { method: "POST" })).status).toBe(409);
  const metadata = (await (await call(e, "/.well-known/oauth-protected-resource/mcp")).json()) as {
    resource: string;
  };
  expect(metadata.resource).toBe(`${ORIGIN}/mcp`);
});

test("a configured base URL and owner code win", async () => {
  const e = env({
    OLAT_MCP_BASE_URL: "https://olat.example.org",
    OLAT_MCP_OWNER_CODE: "a-configured-owner-code",
  });
  expect((await call(e, "/claim", { method: "POST" })).status).toBe(409);
  const metadata = (await (await call(e, "/.well-known/oauth-protected-resource")).json()) as {
    resource: string;
  };
  expect(metadata.resource).toBe("https://olat.example.org/mcp");
});

test("apps are built once per env and origin; a failed build is retried", async () => {
  const e = env();
  expect(appFor(e, ORIGIN)).toBe(appFor(e, ORIGIN));
  const bad = env({ OLAT_MCP_SESSION_KEY: "short" });
  const first = appFor(bad, ORIGIN);
  await expect(first).rejects.toThrow("at least 32");
  await new Promise((resolve) => setTimeout(resolve, 0));
  const second = appFor(bad, ORIGIN);
  expect(second).not.toBe(first);
  await expect(second).rejects.toThrow("at least 32");
});

test("the cron trigger touches OLAT with the stored session", async () => {
  const e = env();
  const app = await appFor(e, "");
  await app.auth.session.save({
    cookies: [{ name: "a", value: "1", domain: "lms.uzh.ch", path: "/" }],
    window_id: "1",
    signed_in_at: null,
  });
  const fetcher = vi.fn(async () => new Response('<body class="o_body">'));
  vi.stubGlobal("fetch", fetcher);
  expect(await scheduledKeepAlive(e)).toBe(true);
  expect(fetcher).toHaveBeenCalledOnce();
  const waits: Promise<unknown>[] = [];
  await worker.scheduled({} as ScheduledController, e, {
    waitUntil: (p: Promise<unknown>) => waits.push(p),
  } as unknown as ExecutionContext);
  expect(await waits[0]).toBe(true);
});
