import { expect, test, vi } from "vitest";
import { RedisStore } from "../../src/storage/redis.ts";

function fake(...replies: Response[]) {
  const fetcher = vi.fn(async (_url: string, _init: RequestInit) => {
    const next = replies.shift();
    if (next === undefined) {
      throw new Error("no reply left");
    }
    return next;
  });
  return { fetcher, store: new RedisStore("https://redis.example/", "tok", fetcher) };
}

const ok = (result: unknown) => Response.json({ result });

test("sends each command as a JSON array with the bearer token", async () => {
  const { fetcher, store } = fake(ok("v"), ok(null), ok("OK"), ok("OK"), ok(1));
  expect(await store.get("k")).toBe("v");
  expect(await store.get("gone")).toBeNull();
  await store.put("k", "v");
  await store.put("k", "v", { ttlSeconds: 0.2 });
  await store.delete("k");
  const bodies = fetcher.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
  expect(bodies).toEqual([
    ["GET", "k"],
    ["GET", "gone"],
    ["SET", "k", "v"],
    ["SET", "k", "v", "EX", "1"],
    ["DEL", "k"],
  ]);
  const [url, init] = fetcher.mock.calls[0] ?? [];
  expect(url).toBe("https://redis.example");
  expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer tok");
});

test("errors from Redis and HTTP failures throw", async () => {
  const { store } = fake(
    Response.json({ error: "WRONGPASS" }, { status: 401 }),
    new Response("down", { status: 502 }),
  );
  await expect(store.get("k")).rejects.toThrow("Redis GET failed: WRONGPASS");
  await expect(store.delete("k")).rejects.toThrow("Redis DEL failed: HTTP 502");
});

test("uses the global fetch by default", async () => {
  const fetcher = vi.fn(async () => ok("v"));
  vi.stubGlobal("fetch", fetcher);
  expect(await new RedisStore("https://r.example", "t").get("k")).toBe("v");
  vi.unstubAllGlobals();
});
